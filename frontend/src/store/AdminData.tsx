import { useAcademy } from './AcademyContext'
export type { ManagedQuestion, Payment, AuditEvent } from './AcademyContext'
export function useAdminData() {
  const { admin, refresh, refreshVersion } = useAcademy()
  if (!admin) throw new Error('The teacher workspace has not loaded.')
  return { ...admin, refresh, refreshVersion }
}
