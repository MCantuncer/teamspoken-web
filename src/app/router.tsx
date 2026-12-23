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
import { CalendarScreen } from '@/features/calendar/CalendarScreen'
import { ToolRoute } from '@/features/channel/ToolScreen'
import { YourDay } from '@/features/day/YourDay'
import { ChannelIndex, ChannelLayout, HomeRedirect, RoomRoute } from '@/features/room/routes'
import { AppShell } from '@/features/shell/AppShell'
import { FlowScreen } from '@/features/tasks/FlowScreen'
import { ItemScreen } from '@/features/tasks/ItemScreen'
import { TasksScreen } from '@/features/tasks/TasksScreen'
import { RouteError } from './RouteError'

// One pathless parent, so every screen breaks into the same error card (RouteError) and an old tab
// after a release reloads instead.
// A new top-level address also goes in the Caddyfile's @app list; any other gets a 404 status.
export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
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
          { path: 'day', element: <YourDay /> },
          {
            path: 'c/:channelId',
            element: <ChannelLayout />,
            children: [
              { index: true, element: <ChannelIndex /> },
              { path: 'r/:roomId', element: <RoomRoute /> },
              {
                path: 'calendar',
                element: (
                  <ToolRoute tool="calendar" render={(channel) => <CalendarScreen channel={channel} />} />
                ),
              },
              {
                path: 'tasks',
                element: <ToolRoute tool="tasks" render={(channel) => <TasksScreen channel={channel} />} />,
              },
              {
                path: 'tasks/projects/:projectId/flow',
                element: <ToolRoute tool="tasks" render={(channel) => <FlowScreen channel={channel} />} />,
              },
              {
                path: 'tasks/:key',
                element: <ToolRoute tool="tasks" render={(channel) => <ItemScreen channel={channel} />} />,
              },
              { path: '*', element: <Navigate to=".." replace /> },
            ],
          },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
