import { createBrowserRouter, Navigate } from 'react-router'
import { InvitePage } from '@/features/auth/InvitePage'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { SignInPage } from '@/features/auth/SignInPage'
import { ChannelIndex, ChannelLayout, HomeRedirect, RoomRoute } from '@/features/room/routes'
import { AppShell } from '@/features/shell/AppShell'

export const router = createBrowserRouter([
  { path: '/invite/:code', element: <InvitePage /> },
  { path: '/sign-in/:token', element: <SignInPage /> },
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <HomeRedirect /> },
      {
        path: 'c/:channelId',
        element: <ChannelLayout />,
        children: [
          { index: true, element: <ChannelIndex /> },
          { path: 'r/:roomId', element: <RoomRoute /> },
          { path: '*', element: <Navigate to=".." replace /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
