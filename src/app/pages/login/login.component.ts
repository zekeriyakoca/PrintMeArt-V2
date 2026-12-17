import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../services/i18n/translate.pipe';
import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthenticationService } from '../../services/authentication/authentication.service';
import { CartService } from '../../services/cart/cart.service';

/**
 * Login component for BFF-style authentication.
 * Renders a login button that triggers backend OAuth flow.
 */
@Component({
  selector: 'app-login',
  imports: [RouterLink, TranslatePipe, CommonModule],
  standalone: true,
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent implements OnInit {
  private readonly authService = inject(AuthenticationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly cartService = inject(CartService);

  currentYear = new Date().getFullYear();
  isLoading = false;
  error: string | null = null;

  ngOnInit(): void {
    // Check if user is already authenticated
    if (this.authService.isAuthenticated()) {
      this.showAccountCartAndNavigate(this.returnUrl());
      return;
    }

    // Check for OAuth callback (user returned from Google)
    // The BFF redirects back to returnUrl after setting the cookie
    this.authService.checkAuthState().subscribe((state) => {
      if (state.isAuthenticated) {
        this.showAccountCartAndNavigate(this.returnUrl());
      }
    });
  }

  /**
   * Initiates Google OAuth login via BFF.
   * User is redirected to Google, then back to BFF callback,
   * then finally back to Angular app with session cookie set.
   */
  signIn(): void {
    this.isLoading = true;
    this.error = null;

    // Redirect to BFF login endpoint
    this.authService.login(this.returnUrl());
  }

  /** The page to go back to after signing in: only a path on this site ('//host' is another site), else home */
  private returnUrl(): string {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? '';
    return /^\/(?![\/\\])/.test(returnUrl) ? returnUrl : '/';
  }

  /**
   * The basket API moves the guest basket into the account by itself; the page only reads the result.
   */
  private showAccountCartAndNavigate(targetUrl: string): void {
    this.cartService.fetchCartItems();
    // The return address can carry a query ('/orders?status=shipped')
    this.router.navigateByUrl(targetUrl);
  }
}
