import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

const isBusy = atom({ plugin: 'charlie', key: 'isBusy' } as const, false)
// Il testo prima della riscrittura, per poter annullare.
const original = atom({ plugin: 'charlie', key: 'original' } as const, null)

const SYSTEM = `Sei Charlie, un esperto di prompt engineering.
Riscrivi il prompt dell'utente perché un assistente AI di programmazione (Claude) lo capisca ed esegua al meglio.
Regole:
- Mantieni ESATTAMENTE l'intento, i fatti, i nomi, i percorsi di file, il codice e i vincoli dell'originale. Non inventare requisiti.
- Rendi l'obiettivo esplicito all'inizio, poi contesto, vincoli e risultato atteso (in elenco puntato se utile).
- Correggi grammatica e ambiguità; sii conciso, niente fronzoli.
- Scrivi nella stessa lingua del prompt originale.
- Rispondi SOLO con il prompt riscritto: nessun preambolo, nessuna spiegazione, nessuna virgoletta attorno.`

async function rewrite($: EngineInterface): Promise<string> {
  if (await read($, isBusy)) return 'Charlie sta già lavorando…'
  const box = await $.prompt.read()
  const draft = box.text.trim()
  if (!draft) {
    $.ui.toast('Charlie: scrivi prima un prompt nella casella')
    return 'Casella vuota'
  }
  await update($, isBusy, () => true)
  $.ui.status('Charlie sta riscrivendo il prompt…')
  try {
    const r = await $.model.complete({
      model: 'sonnet',
      system: SYSTEM,
      prompt: `<prompt_originale>\n${draft}\n</prompt_originale>`,
      maxTokens: 2048,
      effort: 'low',
      timeoutMs: 60000,
    })
    if (!r.isAnswered) {
      $.ui.toast(`Charlie non ci è riuscito (${r.reason})`)
      return `Errore: ${r.reason}`
    }
    const text = r.text.trim()
    await update($, original, () => box.text)
    await $.prompt.fill({ text, mode: 'replace' })
    $.ui.toast('Charlie ha riscritto il prompt: controllalo e invia')
    return 'Prompt riscritto'
  } finally {
    await update($, isBusy, () => false)
    $.ui.status(undefined)
  }
}


export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'charlie',
      description: 'Charlie riscrive meglio il prompt nella casella',
    })
    return next(e)
  })

  on('command.run', { command: 'charlie' }, async $ => ({ text: await rewrite($) }))

  // Una volta inviato, l'annulla non serve più.
  on('prompt.submit', ($, e, next) => {
    void update($, original, () => null).catch(() => undefined)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const busy = await read($, isBusy)
    const prev = await read($, original)

    return (
      <Box>
        <Button
          key="charlie"
          label={busy ? 'Charlie…' : '✨ Charlie'}
          onPress={() => void rewrite($)}
        />
        {prev !== null && !busy && (
          <Button
            key="undo"
            label="Annulla"
            onPress={async () => {
              await $.prompt.fill({ text: prev, mode: 'replace' })
              await update($, original, () => null)
            }}
          />
        )}
        {busy && <Text dimColor> sta riscrivendo il tuo prompt…</Text>}
      </Box>
    )
  })
}
