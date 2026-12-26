import { FsObjectsService } from '@/prisma/fs-objects.service';
import type { E2eApp } from './interfaces';

/** Stores `text` as a judge file and returns its digest. */
export function storeText(e2e: E2eApp, text: string): Promise<string> {
  return e2e.app
    .get(FsObjectsService)
    .store(new TextEncoder().encode(text), 'e2e data');
}
