import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SILENT_ERRORS } from '../../interceptors/error.interceptor';

/** The profile page shows its own translated errors, so the interceptor's toast stays away */
const OWN_ERRORS = { context: new HttpContext().set(SILENT_ERRORS, true) };

export interface Address {
  id: number;
  type: string;
  name: string;
  street1: string;
  street2?: string | null;
  city: string;
  state: string;
  zip: string;
  country: string;
  phone?: string | null;
  isDefault: boolean;
}

export type AddressRequest = Pick<Address, 'name' | 'street1' | 'street2' | 'city' | 'state' | 'zip' | 'country' | 'phone'>;

export interface UserProfile {
  fullName: string;
  /** The account email; it cannot be changed here */
  email: string;
  phone?: string | null;
  /** The one saved address, which checkout starts from; null until saved */
  defaultAddress: Address | null;
}

export interface UpdateProfileRequest {
  fullName: string;
  phone?: string;
}

/**
 * Profile and saved address of the signed-in user. Every call returns the updated profile.
 */
@Injectable({
  providedIn: 'root',
})
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.serviceUrls['bff']}/bff/v1/ordering/profile`;

  /** `ownErrors`: the caller shows a failed load itself */
  getProfile(ownErrors = false): Observable<UserProfile> {
    return this.http.get<UserProfile>(this.baseUrl, ownErrors ? OWN_ERRORS : {});
  }

  updateProfile(data: UpdateProfileRequest): Observable<UserProfile> {
    return this.http.put<UserProfile>(this.baseUrl, data, OWN_ERRORS);
  }

  /** Creates or replaces the saved address */
  saveAddress(address: AddressRequest): Observable<UserProfile> {
    return this.http.put<UserProfile>(`${this.baseUrl}/address`, address, OWN_ERRORS);
  }
}
