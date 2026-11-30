import type { Test } from 'supertest';

/** Waits for `pending` and checks it failed with `status` and error `code`. */
export async function expectErrorCode(
  pending: Test,
  status: number,
  code: string,
): Promise<void> {
  const actualResponse = await pending.expect(status);
  expect(actualResponse.body).toMatchObject({ code });
}
