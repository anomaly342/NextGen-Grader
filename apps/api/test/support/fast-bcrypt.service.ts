import { hash } from 'bcrypt';
import { BcryptService } from '@/bcrypt/bcrypt.service';

/** bcrypt's lowest cost: about 1 ms per hash instead of about 250 ms at the real cost. */
const E2E_SALT_ROUNDS = 4;

/**
 * Real bcrypt at the lowest cost. Every signed-in e2e User hashes a password in
 * Credential setup, and at the real cost that hashing took most of the suite's time.
 */
export class FastBcryptService extends BcryptService {
  override hash(plain: string): Promise<string> {
    return hash(plain, E2E_SALT_ROUNDS);
  }
}
