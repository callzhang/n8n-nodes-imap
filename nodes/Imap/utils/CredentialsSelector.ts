/**
 * @deprecated This file is maintained for backward compatibility.
 * Please import from '../shared/credentials' instead.
 */

// Re-export from new location
export {
  credentialNames,
  getImapCredentials
} from '../shared/credentials';

// Re-export constants from types
export {
  CREDENTIALS_TYPE_THIS_NODE,
  CREDENTIALS_TYPE_CORE_IMAP_ACCOUNT,
  CREDENTIALS_TYPE_OAUTH2
} from '../types';
