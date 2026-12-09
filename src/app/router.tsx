import { createBrowserRouter, Navigate } from 'react-router'
import { InvitePage } from '@/features/auth/InvitePage'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { RoomIndex } from '@/features/room/RoomIndex'
import { RoomPage } from '@/features/room/RoomPage'
import { AppShell } from '@/features/shell/AppShell'

export const router = createBrowserRouter([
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
