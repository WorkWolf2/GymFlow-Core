import { httpClient } from '@core/api/httpClient';

export interface CourseTypeItem {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  active: boolean;
}

export interface CourseItem {
  id: string;
  courseTypeId: string;
  courseTypeName: string | null;
  name: string;
  description: string | null;
  instructorName: string | null;
  maxParticipants: number | null;
  color: string | null;
  active: boolean;
}

export const coursesApi = {
  listCourses: () => httpClient.get<CourseItem[]>('/api/courses'),
  createCourse: (payload: {
    courseTypeId: string;
    name: string;
    instructorName?: string;
    maxParticipants?: number;
    color?: string;
    active?: boolean;
  }) => httpClient.post<CourseItem>('/api/courses', payload),
  deleteCourse: (id: string) => httpClient.del<void>(`/api/courses/${id}`),

  listTypes: () => httpClient.get<CourseTypeItem[]>('/api/course-types'),
  createType: (payload: { name: string; color?: string; active?: boolean }) =>
    httpClient.post<CourseTypeItem>('/api/course-types', payload),
  deleteType: (id: string) => httpClient.del<void>(`/api/course-types/${id}`),
};
