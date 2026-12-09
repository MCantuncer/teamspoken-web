import { createBrowserRouter, Navigate } from 'react-router'
import { InvitePage } from '@/features/auth/InvitePage'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { RoomIndex } from '@/features/room/RoomIndex'
import { RoomPage } from '@/features/room/RoomPage'
import { AppShell } from '@/features/shell/AppShell'

/** Design concepts: static mock screens, served by the dev server only (left out of a build). */
const devRoutes = import.meta.env.DEV
  ? [
      {
        path: '/concepts/:id',
        lazy: async () => ({ Component: (await import('@/concepts/ConceptRoute')).ConceptRoute }),
      },
    ]
  : []

export const router = createBrowserRouter([
  ...devRoutes,
  { path: '/invite/:code', element: <InvitePage /> },
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <RoomIndex /> },
      { path: 'rooms/:roomId', element: <RoomPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
