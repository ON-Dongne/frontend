import { request } from './client'
import { me, mySearches } from '@/mocks/users'

export const getMe = () => request('GET', '/users/me', { mock: me })

export const updateRadius = (alertRadiusKm) =>
  request('PUT', '/users/me/radius', { body: { alertRadiusKm }, mock: { ...me, alertRadiusKm } })

export const getMySearches = () => request('GET', '/users/me/searches', { mock: mySearches })
