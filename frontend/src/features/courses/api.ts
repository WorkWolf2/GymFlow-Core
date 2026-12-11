import { httpClient } from '@core/api/httpClient';

export interface CourseTypeItem {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  active: boolean;
}

export interface CourseTypeRequest {
  name: string;
  description?: string | null;
  color: string;
  active: boolean;
}

export interface CourseItem {
  id: string;
  courseTypeId: string;
  courseTypeName: string | null;
  courseTypeColor?: string | null;
  name: string;
  description: string | null;
  instructorName: string | null;
  maxParticipants: number | null;
  color: string | null;
  active: boolean;
}

export interface CourseRequest {
  courseTypeId: string;
  name: string;
  description?: string | null;
  instructorName?: string | null;
  maxParticipants?: number | null;
  color: string;
  active: boolean;
}

export const coursesApi = {
  listCourses: () => httpClient.get<CourseItem[]>('/api/courses'),
  listCoursesFiltered: (params?: { activeOnly?: boolean; courseTypeId?: string }) => {
    const query = new URLSearchParams();
    if (params?.activeOnly !== undefined) {
      query.set('activeOnly', String(params.activeOnly));
    }
    if (params?.courseTypeId) {
      query.set('courseTypeId', params.courseTypeId);
    }
    const qs = query.toString();
    return httpClient.get<CourseItem[]>(`/api/courses${qs ? `?${qs}` : ''}`);
  },
  createCourse: (payload: CourseRequest) =>
    httpClient.post<CourseItem>('/api/courses', payload),
  updateCourse: (id: string, payload: CourseRequest) =>
    httpClient.put<CourseItem>(`/api/courses/${id}`, payload),
  deleteCourse: (id: string) => httpClient.del<void>(`/api/courses/${id}`),

  listTypes: (activeOnly = false) =>
    httpClient.get<CourseTypeItem[]>(`/api/course-types?activeOnly=${activeOnly}`),
  createType: (payload: CourseTypeRequest) =>
    httpClient.post<CourseTypeItem>('/api/course-types', payload),
  updateType: (id: string, payload: CourseTypeRequest) =>
    httpClient.put<CourseTypeItem>(`/api/course-types/${id}`, payload),
  deleteType: (id: string) => httpClient.del<void>(`/api/course-types/${id}`),
};
