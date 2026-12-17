import type { ToolMode } from '../../core/types'
import { TOOL_HELP } from './helpContent'
import styles from './HelpSteps.module.css'

/** Passo a passo e observações de uma ferramenta. */
export function HelpSteps({ mode }: { mode: ToolMode }) {
  const { steps, tips } = TOOL_HELP[mode]
  return (
    <div className={styles.steps}>
      <h3>Como usar</h3>
      <ol>
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <h3>Bom saber</h3>
      <ul>
        {tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </div>
  )
}
