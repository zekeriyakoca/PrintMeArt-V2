import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, ElementRef, input, output, ViewChild, signal, inject } from '@angular/core';
import { IconComponent } from '../shared/icon/icon.component';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { CommonApiService } from '../../services/api/common-api.service';
import { canShowImage, isImageFile } from '../../shared/web-image-file';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-custom-design-upload',
  standalone: true,
  imports: [TranslatePipe, IconComponent],
  templateUrl: './custom-design-upload.component.html',
  styleUrl: './custom-design-upload.component.scss',
})
export class CustomDesignUploadComponent {
  private readonly analytics = inject(AnalyticsService);
  private readonly commonApiService = inject(CommonApiService);

  @ViewChild('fileInput') fileInput!: ElementRef<HTMLInputElement>;

  /** The page already shows a photo (also one remembered from an earlier visit): the big placeholder stays away */
  hasImage = input(false);

  /** Emits local blob URL for immediate preview */
  imageUrlSelected = output<string | null>();
  /** Emits the permanent uploaded URL when upload completes */
  imageUploaded = output<string>();
  /** Emits upload error message if upload fails */
  uploadError = output<string>();

  selectedFile = signal<File | null>(null);
  isDragging = signal(false);
  isUploading = signal(false);
  private upload: Subscription | null = null;
  /** The file chosen last: a check still running for an earlier one no longer counts */
  private checking: File | null = null;

  openFileDialog(): void {
    this.fileInput?.nativeElement?.click();
  }

  handleFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.processFile(input.files[0]);
    }
  }

  handleDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (isImageFile(file)) {
        this.processFile(file);
      } else {
        this.analytics.trackCustomUpload('custom_upload_rejected', {
          reason: 'not_image',
          mimeType: file.type,
        });
      }
    }
  }

  handleDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(true);
  }

  handleDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
  }

  /** The photo is taken off the page: an upload still on its way is dropped too */
  reset(): void {
    this.checking = null;
    this.upload?.unsubscribe();
    this.upload = null;
    this.isUploading.set(false);
    this.isDragging.set(false);
    this.selectedFile.set(null);
    this.clearInput();
  }

  /** So the same file can be chosen again */
  private clearInput(): void {
    if (this.fileInput?.nativeElement) {
      this.fileInput.nativeElement.value = '';
    }
  }

  private async processFile(file: File): Promise<void> {
    const sizeMb = file.size / (1024 * 1024);

    if (sizeMb > 150) {
      this.analytics.trackCustomUpload('custom_upload_rejected', {
        reason: 'too_large',
        sizeMb,
        mimeType: file.type,
      });
      this.uploadError.emit('upload.tooLarge');
      return;
    }

    // HEIC outside Safari, TIFF, raw: the page could not show the design, so a JPG is asked for. The photo before stays
    this.checking = file;
    const shows = await canShowImage(file);
    if (this.checking !== file) return;
    this.checking = null;
    if (!shows) {
      this.analytics.trackCustomUpload('custom_upload_rejected', {
        reason: 'no_preview',
        sizeMb,
        mimeType: file.type,
      });
      this.clearInput();
      this.uploadError.emit('upload.notShown');
      return;
    }

    this.analytics.trackCustomUpload('custom_upload_selected', {
      sizeMb,
      mimeType: file.type,
    });

    this.selectedFile.set(file);
    this.imageUrlSelected.emit(URL.createObjectURL(file));
    this.uploadToBackend(file, sizeMb);
  }

  private uploadToBackend(file: File, sizeMb: number): void {
    this.isUploading.set(true);

    this.upload?.unsubscribe();
    this.upload = this.commonApiService.uploadImage(file).subscribe({
      next: (uploadedUrl) => {
        this.isUploading.set(false);
        this.analytics.trackCustomUpload('custom_upload_success', {
          sizeMb,
          image_url: uploadedUrl,
          file_type: file.type,
        });
        this.imageUploaded.emit(uploadedUrl);
      },
      error: () => {
        this.isUploading.set(false);
        this.analytics.trackCustomUpload('custom_upload_rejected', {
          reason: 'upload_failed',
          sizeMb,
        });
        this.uploadError.emit('errors.upload');
      },
    });
  }
}
