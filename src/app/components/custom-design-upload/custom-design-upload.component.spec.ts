import { APP_BASE_HREF } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { CommonApiService } from '../../services/api/common-api.service';
import { AnalyticsService } from '../../services/telemetry/analytics.service';
import { CustomDesignUploadComponent } from './custom-design-upload.component';

const UPLOADED = 'https://example.test/photo.png';
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('CustomDesignUploadComponent', () => {
  let fixture: ComponentFixture<CustomDesignUploadComponent>;
  let api: jasmine.SpyObj<CommonApiService>;
  let analytics: jasmine.SpyObj<AnalyticsService>;
  let errors: string[];
  let shown: (string | null)[];

  const png = () => new File([Uint8Array.from(atob(PIXEL), (c) => c.charCodeAt(0))], 'photo.png', { type: 'image/png' });
  const unreadable = () => new File(['no picture this browser knows'], 'photo.heic', { type: 'image/heic' });

  const drop = (file: File) =>
    fixture.componentInstance.handleDrop({ preventDefault: () => {}, dataTransfer: { files: [file] } } as unknown as DragEvent);
  const until = async (check: () => boolean) => {
    for (let i = 0; i < 100 && !check(); i++) await new Promise((resolve) => setTimeout(resolve, 10));
  };

  beforeEach(() => {
    api = jasmine.createSpyObj('CommonApiService', ['uploadImage']);
    api.uploadImage.and.returnValue(of(UPLOADED));
    analytics = jasmine.createSpyObj('AnalyticsService', ['trackCustomUpload']);
    TestBed.configureTestingModule({
      imports: [CustomDesignUploadComponent],
      providers: [
        { provide: APP_BASE_HREF, useValue: '/en/' },
        { provide: CommonApiService, useValue: api },
        { provide: AnalyticsService, useValue: analytics },
      ],
    });
    fixture = TestBed.createComponent(CustomDesignUploadComponent);
    errors = [];
    shown = [];
    fixture.componentInstance.uploadError.subscribe((message) => errors.push(message));
    fixture.componentInstance.imageUrlSelected.subscribe((url) => shown.push(url));
    fixture.detectChanges();
  });

  it('shows and uploads a photo the browser can show', async () => {
    drop(png());
    await until(() => api.uploadImage.calls.any());
    expect(shown.length).toBe(1);
    expect(api.uploadImage).toHaveBeenCalledTimes(1);
    expect(errors).toEqual([]);
  });

  it('asks for a JPG when the browser cannot show the photo, and uploads nothing', async () => {
    drop(unreadable());
    await until(() => errors.length > 0);
    expect(errors).toEqual(['upload.notShown']);
    expect(shown).toEqual([]);
    expect(api.uploadImage).not.toHaveBeenCalled();
    expect(fixture.componentInstance.selectedFile()).toBeNull();
    const [name, props] = analytics.trackCustomUpload.calls.mostRecent().args;
    expect(name).toBe('custom_upload_rejected');
    expect(String(props['reason'])).toBe('no_preview');
  });

  it('keeps only the file chosen last', async () => {
    drop(unreadable());
    drop(png());
    await until(() => api.uploadImage.calls.any());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(errors).toEqual([]);
    expect(api.uploadImage).toHaveBeenCalledTimes(1);
  });
});
