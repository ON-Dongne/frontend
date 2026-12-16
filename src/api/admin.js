import { request } from './client'
import { adminSummary } from '@/mocks/admin'
import { reports } from '@/mocks/reports'

export const getAdminSummary = () => request('GET', '/admin/summary', { mock: adminSummary })

export const getAdminReports = () => request('GET', '/admin/reports', { mock: reports })

export const updateReportStatus = (reportId, status) =>
  request('PATCH', `/admin/reports/${reportId}`, { body: { status }, mock: { reportId, status } })
