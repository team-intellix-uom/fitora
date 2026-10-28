/**
 * Public API of the Auth feature — the ONLY file other code may import from:
 *   import { authFeature } from '@/features/auth';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const authFeature = defineFeature({ meta: featureMeta, routes, nav });

export { AuthLayout } from './components/AuthLayout';
export { EmailVerificationBanner } from './components/EmailVerificationBanner';
export { handlers as mockHandlers } from './mocks';
