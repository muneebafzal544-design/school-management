import api from './axios';

export const getMyFeatures     = ()             => api.get('/features');
export const listFeatures      = ()             => api.get('/platform/features');
export const setSchoolFeatures = (id, disabled) => api.put(`/platform/schools/${id}/features`, { disabled });
export const getSchoolActivity = (id)           => api.get(`/platform/schools/${id}/activity`);
export const listBlockedIps    = ()             => api.get('/platform/blocked-ips');
export const blockIp           = (ip, reason)   => api.post('/platform/blocked-ips', { ip, reason });
export const unblockIp         = (ip)           => api.delete(`/platform/blocked-ips/${encodeURIComponent(ip)}`);
