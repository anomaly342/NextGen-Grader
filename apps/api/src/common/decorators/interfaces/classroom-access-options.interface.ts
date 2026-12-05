/** What `@ClassroomAccess` asks of the caller beyond being in the Classroom. */
export interface ClassroomAccessOptions {
  /** Only the Classroom owner may: 403 FORBIDDEN for another ClassroomTeacher. */
  readonly ownerOnly?: boolean;
}
