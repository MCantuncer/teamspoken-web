import type { GlassDialogProps } from '@/components/liquid-glass/glass-dialog'

/** The controller a (non-alert) GlassDialog takes, from `createDialogController()`. */
export type DialogController = NonNullable<Extract<GlassDialogProps, { alert?: false }>['controller']>
