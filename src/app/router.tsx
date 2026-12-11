import { createBrowserRouter, Navigate } from 'react-router'
import { AdminPage } from '@/features/admin/AdminPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { InvitePage } from '@/features/auth/InvitePage'
import { LoginPage } from '@/features/auth/LoginPage'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { SignInPage } from '@/features/auth/SignInPage'
import { SignUpPage } from '@/features/auth/SignUpPage'
import { VerifyEmailPage } from '@/features/auth/VerifyEmailPage'
import { ChannelIndex, ChannelLayout, HomeRedirect, RoomRoute } from '@/features/room/routes'
import { AppShell } from '@/features/shell/AppShell'

export const router = createBrowserRouter([
  { path: '/invite/:code', element: <InvitePage /> },
  { path: '/sign-in/:token', element: <SignInPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/sign-up', element: <SignUpPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password/:token', element: <ResetPasswordPage /> },
  { path: '/verify-email/:token', element: <VerifyEmailPage /> },
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <HomeRedirect /> },
      { path: 'admin', element: <AdminPage /> },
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
