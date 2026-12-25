import { ApiError } from '@repo/lib/api/api-error';
import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { parseUser } from '@/lib/parse-user';
import type { Problem, Problems, SubmissionItem } from '@/lib/problems';
import type {
  ClassmatesPage,
  StudentClassroom,
  StudentTeachers,
} from '@/lib/student-classroom';
import type { ModelRow, User } from '@repo/prisma';

/** Same default as `next.config`'s `/api` rewrite. */
const DEFAULT_API_INTERNAL_URL = 'http://localhost:4000';

/** Nest's global prefix. */
const API_PREFIX = '/api/v1';

/**
 * The server-only client, for the proxy (middleware) and server components.
 * It is the only code that knows the Nest host (`API_INTERNAL_URL`), and it
 * sends the incoming request's cookies with every call. Never import it from
 * a client component.
 */
export class ServerClient {
  private readonly baseUrl = (
    process.env['API_INTERNAL_URL'] ?? DEFAULT_API_INTERNAL_URL
  ).replace(/\/+$/, '');

  /**
   * `cookie` is the incoming request's `Cookie` header. Proxy:
   * `request.headers.get('cookie')`. Server component:
   * `(await headers()).get('cookie')`.
   */
  constructor(private readonly cookie: string | null) {}

  /**
   * The signed-in User, or null when there is no cookie or the session is
   * not current (401 `NOT_SIGNED_IN`). Throws ApiError on any other failure.
   */
  async getMe(): Promise<User | null> {
    if (!this.cookie) return null;
    const res = await this.get('/auth/me');
    if (res.status === 401) return null;
    if (!res.ok) throw await ApiError.fromResponse(res);
    return parseUser(await res.json());
  }

  /**
   * The Classroom as the signed-in Student sees it, or null on 404
   * `CLASSROOM_NOT_FOUND` (no such Classroom, or no Enrollment in it).
   * Throws ApiError on any other failure.
   */
  getClassroom(
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<StudentClassroom | null> {
    return this.getJsonOrNull<StudentClassroom>(`/classrooms/${classroomId}`);
  }

  /**
   * The teachers of the Classroom as the signed-in Student sees them, or
   * null on 404 `CLASSROOM_NOT_FOUND`. Throws ApiError on any other failure.
   */
  getTeachers(
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<StudentTeachers | null> {
    return this.getJsonOrNull<StudentTeachers>(
      `/classrooms/${classroomId}/teachers`,
    );
  }

  /**
   * One page of the signed-in Student's own Section's classmates, or null on
   * 404 `CLASSROOM_NOT_FOUND`. Throws ApiError on any other failure.
   */
  getClassmates(
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
    page: number,
    pageSize: number,
  ): Promise<ClassmatesPage | null> {
    return this.getJsonOrNull<ClassmatesPage>(
      `/classrooms/${classroomId}/sections/${sectionNumber}/students?${new URLSearchParams(
        { page: String(page), pageSize: String(pageSize) },
      ).toString()}`,
    );
  }

  /**
   * The signed-in Student's own Section's opened Problems with their scores,
   * or null on 404 `CLASSROOM_NOT_FOUND`. Throws ApiError on any other failure.
   */
  getProblems(
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<Problems | null> {
    return this.getJsonOrNull<Problems>(
      `/classrooms/${classroomId}/sections/${sectionNumber}/problems`,
    );
  }

  /**
   * The number of the signed-in Student's Section in the Classroom, or null
   * on 404 `CLASSROOM_NOT_FOUND`. Throws ApiError on any other failure.
   */
  async getMySectionNumber(
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<ModelRow<'Section'>['number'] | null> {
    const answer = await this.getJsonOrNull<{
      sectionNumber: ModelRow<'Section'>['number'];
    }>(`/classrooms/${classroomId}/my-section`);
    return answer?.sectionNumber ?? null;
  }

  /**
   * The Problem as the signed-in Student sees it, or null on 404
   * `PROBLEM_NOT_FOUND` (no such Problem, or not one opened for their
   * Section). Throws ApiError on any other failure.
   */
  getProblem(problemId: ModelRow<'Problem'>['id']): Promise<Problem | null> {
    return this.getJsonOrNull<Problem>(`/problems/${problemId}`);
  }

  /**
   * The signed-in Student's Submissions to the Problem (the newest `limit`, or
   * all), newest first, or null on 404 `PROBLEM_NOT_FOUND`. Throws ApiError on
   * any other failure.
   */
  getSubmissions(
    problemId: ModelRow<'Problem'>['id'],
    limit?: number,
  ): Promise<readonly SubmissionItem[] | null> {
    const query = limit ? `?limit=${limit}` : '';
    return this.getJsonOrNull<readonly SubmissionItem[]>(
      `/problems/${problemId}/submissions${query}`,
    );
  }

  /** The JSON body of a GET, or null on 404 `CLASSROOM_NOT_FOUND` or `PROBLEM_NOT_FOUND`. */
  private async getJsonOrNull<Body>(path: string): Promise<Body | null> {
    try {
      return await this.getJson<Body>(path);
    } catch (error) {
      if (isResourceNotFound(error)) return null;
      throw error;
    }
  }

  /** The JSON body of a GET of `path`. Throws ApiError when the answer is not 2xx. */
  private async getJson<Body>(path: string): Promise<Body> {
    const res = await this.get(path);
    if (!res.ok) throw await ApiError.fromResponse(res);
    return (await res.json()) as Body;
  }

  /** A GET of `path` under Nest's prefix, with the cookie and never cached. */
  private get(path: string): Promise<Response> {
    return fetch(`${this.baseUrl}${API_PREFIX}${path}`, {
      headers: this.cookie ? { cookie: this.cookie } : {},
      cache: 'no-store',
    });
  }
}

/** Whether `error` is the API's 404 for a Classroom or a Problem: it does not exist, or the Student may not see it. */
function isResourceNotFound(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === API_ERROR_CODE.CLASSROOM_NOT_FOUND ||
      error.code === API_ERROR_CODE.PROBLEM_NOT_FOUND)
  );
}
