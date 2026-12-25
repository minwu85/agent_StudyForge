import { getCourses } from '../services/courseApi'
import { useLoad } from './useLoad'

const firstCourse = () => getCourses().then((courses) => courses[0] ?? null)

/** The course the app works in: the first one on the server. */
export function useCourse() {
  const { data, failure, retry } = useLoad(firstCourse)
  return {
    course: data ?? null,
    /** The server answered and has none: nothing can be asked about. */
    missing: data === null,
    failed: failure !== null,
    retry,
  }
}
