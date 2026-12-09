import { lazy, Suspense } from 'react'
import { Link, useParams } from 'react-router'

const concepts = {
  '1': lazy(() => import('./stage/StageConcept')),
  '2': lazy(() => import('./spatial/SpatialConcept')),
  '3': lazy(() => import('./signal/SignalConcept')),
  a: lazy(() => import('./r3a/Concept')),
  b: lazy(() => import('./r3b/Concept')),
  // Phone frames: same components, the screenshot sets the viewport.
} as const

/** `/concepts/1`, `/2`, `/3`: one static mock screen per art direction. Dev server only. */
export function ConceptRoute() {
  const { id = '1' } = useParams()
  const Concept = concepts[id as keyof typeof concepts]
  if (!Concept) {
    return (
      <main className="grid h-dvh place-items-center text-white/70">
        <nav className="flex gap-4">
          {Object.keys(concepts).map((key) => (
            <Link key={key} to={`/concepts/${key}`} className="underline">
              Concept {key}
            </Link>
          ))}
        </nav>
      </main>
    )
  }
  return (
    <Suspense fallback={null}>
      <Concept />
    </Suspense>
  )
}
