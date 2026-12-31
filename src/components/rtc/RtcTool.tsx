import { useEffect, useMemo, useRef, useState } from 'react'
import { CAMPOS, type Campo, type CampoId } from '../../core/rtc/campos'
import { cabecalhos, nomeColuna, type Origem } from '../../core/rtc/mapeamento'
import { preencherModelo } from '../../core/rtc/modelo'
import { carregarModelo, type ModeloRtc } from '../../core/rtc/modeloAsset'
import { normalizar, type Resultado } from '../../core/rtc/normalizador'
import { type useRtcNormalizer } from '../../hooks/useRtcNormalizer'
import { download } from '../../utils/files'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'
import { SegmentedControl } from '../ui/SegmentedControl'
import { SelectField, type SelectOption } from '../ui/SelectField'
import { TextField } from '../ui/TextField'
import styles from './RtcTool.module.css'

const ACCEPT = '.xlsx,.ods,.csv'
const PREVIEW_ROWS = 12
const FONTE_ROWS = 8
const FONTE_COLS = 12
const ISSUE_LIMIT = 50

/** Os campos reunidos por grupo, na ordem em que aparecem. */
const GRUPOS = CAMPOS.reduce<{ grupo: Campo['grupo']; campos: Campo[] }[]>((grupos, campo) => {
  const ultimo = grupos.at(-1)
  if (ultimo && ultimo.grupo === campo.grupo) ultimo.campos.push(campo)
  else grupos.push({ grupo: campo.grupo, campos: [campo] })
  return grupos
}, [])

/** O valor de origem de um campo virado em texto para o <select>. */
const valorOrigem = (origem: Origem) => (origem.tipo === 'coluna' ? `col:${origem.coluna}` : origem.tipo)

const pct = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`

type Aba = 'regras' | 'ncm' | 'excecoes' | 'cfop'

interface Previa {
  colunas: string[]
  linhas: string[][]
  total: number
}

/** Ferramenta "Normalizador RTC": planilha do cliente → modelo RTC de importação do iCompany. */
export function RtcTool({
  state,
  openFile,
  chooseSheet,
  setLinhaCabecalho,
  setOrigem,
  setLojas,
  setTabelas,
  reset,
}: ReturnType<typeof useRtcNormalizer>) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [aba, setAba] = useState<Aba>('regras')
  const [modelo, setModelo] = useState<ModeloRtc | null>(null)
  const [modeloErro, setModeloErro] = useState('')
  const [baixando, setBaixando] = useState(false)

  useEffect(() => {
    let vivo = true
    carregarModelo().then(
      (m) => vivo && setModelo(m),
      () => vivo && setModeloErro('Não foi possível carregar o modelo RTC embutido.'),
    )
    return () => {
      vivo = false
    }
  }, [])

  const sheet = state.sheets[state.sheetIndex]
  const headers = useMemo(() => (sheet ? cabecalhos(sheet.rows, state.linhaCabecalho) : []), [sheet, state.linhaCabecalho])
  const dados = useMemo(() => (sheet ? sheet.rows.slice(state.linhaCabecalho + 1) : []), [sheet, state.linhaCabecalho])

  const resultado = useMemo<Resultado | null>(() => {
    if (state.status !== 'ready' || !sheet) return null
    return normalizar({
      linhas: sheet.rows,
      primeiraLinha: 1,
      linhaCabecalho: state.linhaCabecalho,
      mapeamento: state.mapeamento,
      oficiais: modelo?.oficiais,
    })
  }, [state.status, sheet, state.linhaCabecalho, state.mapeamento, modelo])

  const faltando = CAMPOS.filter((campo) => campo.obrigatorio && state.mapeamento[campo.id].tipo === 'vazio')

  const opcoesColuna: SelectOption<string>[] = [
    { value: 'vazio', label: '— não usar' },
    { value: 'fixo', label: 'Valor fixo para todos' },
    ...headers.map((header, index) => ({ value: `col:${index}`, label: `${nomeColuna(index)} · ${header}` })),
  ]

  const trocarOrigem = (id: CampoId, valor: string) => {
    if (valor === 'vazio') setOrigem(id, { tipo: 'vazio' })
    else if (valor === 'fixo') {
      const atual = state.mapeamento[id]
      setOrigem(id, { tipo: 'fixo', valor: atual.tipo === 'fixo' ? atual.valor : (CAMPOS.find((c) => c.id === id)?.padrao ?? '') })
    } else setOrigem(id, { tipo: 'coluna', coluna: Number(valor.slice(4)), fracao: false })
  }

  /** Até 3 exemplos distintos da coluna, para conferir se é o valor esperado. */
  const exemplos = (coluna: number): string => {
    const vistos = new Set<string>()
    for (const linha of dados) {
      const v = (linha[coluna] ?? '').trim()
      if (v) vistos.add(v)
      if (vistos.size >= 3) break
    }
    return [...vistos].join(' · ')
  }

  const previa: Previa = useMemo(() => {
    if (!resultado) return { colunas: [], linhas: [], total: 0 }
    if (aba === 'ncm') {
      return {
        colunas: ['NCM', 'Regra', 'Descrição', 'Produtos', 'Fora da regra'],
        linhas: resultado.ncms.map((n) => [
          n.ncm,
          n.regra,
          n.descricao,
          String(n.produtos),
          n.divergentes ? String(n.divergentes) : '—',
        ]),
        total: resultado.ncms.length,
      }
    }
    if (aba === 'excecoes') {
      return {
        colunas: ['Exceção', 'Descrição', 'Regra', 'Produtos', 'NCMs'],
        linhas: resultado.excecoes.map((e) => [e.id, e.descricao, e.regra, String(e.produtos.length), e.ncms.join(', ')]),
        total: resultado.excecoes.length,
      }
    }
    if (aba === 'cfop') {
      return {
        colunas: ['CFOP', 'Regra', 'Descrição'],
        linhas: resultado.cfops.map((c) => [c.cfop, c.regra, c.descricao]),
        total: resultado.cfops.length,
      }
    }
    return {
      colunas: [
        'Regra',
        'Descrição',
        'CST',
        'cClassTrib',
        'CBS %',
        'CBS red %',
        'IBS UF %',
        'IBS Mun %',
        'IS CST',
        'IS %',
        'Produtos',
        'NCMs',
      ],
      linhas: resultado.regras.map((r) => [
        r.id,
        r.descricao,
        r.cst,
        r.cclasstrib,
        pct(r.cbsAliq),
        pct(r.cbsRed),
        pct(r.ibsUfAliq),
        pct(r.ibsMunAliq),
        r.isCst || '—',
        r.isCst ? pct(r.isAliq) : '—',
        String(r.produtos),
        String(r.ncms),
      ]),
      total: resultado.regras.length,
    }
  }, [resultado, aba])

  const chooseFile = () => fileRef.current?.click()
  const onFile = (file: File | undefined) => {
    if (file) void openFile(file)
  }

  const baixar = async () => {
    if (!resultado || !modelo) return
    setBaixando(true)
    try {
      const lojas = state.lojas.split(/[\s,;]+/).filter(Boolean)
      const tabelas = state.tabelas.split(/[\s,;]+/).filter(Boolean)
      const blob = await preencherModelo(modelo.bytes, { ...resultado, lojas, tabelas })
      download(blob, 'RTC_modelo.xlsx')
    } finally {
      setBaixando(false)
    }
  }

  const podeBaixar = !!resultado && !!modelo && faltando.length === 0 && resultado.regras.length > 0

  return (
    <div className={styles.tool}>
      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        className={styles.file}
        onChange={(event) => {
          onFile(event.target.files?.[0])
          event.target.value = ''
        }}
      />

      {state.status !== 'ready' ? (
        <div
          className={styles.drop}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            onFile(event.dataTransfer.files?.[0])
          }}
        >
          <EmptyState
            icon={state.status === 'error' ? 'error' : 'wand'}
            tone={state.status === 'error' ? 'error' : 'normal'}
            title={
              state.status === 'loading'
                ? `Lendo ${state.fileName}…`
                : state.status === 'error'
                  ? state.error
                  : 'Abra a planilha de tributação do cliente'
            }
            actions={
              state.status !== 'loading' && (
                <Button variant="primary" icon="upload" onClick={chooseFile}>
                  {state.status === 'error' ? 'Escolher outro arquivo' : 'Abrir planilha'}
                </Button>
              )
            }
          >
            {state.status !== 'error' &&
              'Aceita .xlsx, .ods e .csv. O ToolKit reconhece as colunas, monta as regras e preenche o modelo RTC (abas Regras, NCM, ICMS_CFOP e Exceções) do importador do iCompany. Nada é salvo nem sai do computador.'}
          </EmptyState>
        </div>
      ) : (
        <div className={styles.workspace}>
          <section className={styles.source} aria-label="Arquivo">
            <div className={styles.fileInfo}>
              <Icon name="sheet" size={18} />
              <span className={styles.fileName} title={state.fileName}>
                {state.fileName}
              </span>
              <span className={styles.count}>{dados.length} linhas</span>
            </div>
            <div className={styles.sourceOptions}>
              {state.sheets.length > 1 && (
                <SelectField
                  label="Aba"
                  value={String(state.sheetIndex)}
                  options={state.sheets.map((item, index) => ({ value: String(index), label: item.name }))}
                  onChange={(value) => chooseSheet(Number(value))}
                />
              )}
              <TextField
                label="Linha do cabeçalho"
                value={String(state.linhaCabecalho + 1)}
                onChange={(value) => {
                  const n = Math.max(1, Math.min(sheet ? sheet.rows.length : 1, Number(value) || 1))
                  setLinhaCabecalho(n - 1)
                }}
              />
              <Button icon="upload" onClick={chooseFile}>
                Trocar arquivo
              </Button>
              <Button icon="clear" variant="quiet" onClick={reset}>
                Limpar
              </Button>
            </div>
            <FontePreview rows={sheet?.rows ?? []} linhaCabecalho={state.linhaCabecalho} />
          </section>

          <section className={styles.mapping} aria-label="De-para das colunas">
            <h2 className={styles.sectionTitle}>De-para das colunas</h2>
            <p className={styles.sectionHint}>
              Diga de onde sai cada campo do modelo. As colunas reconhecidas pelo nome já vêm ligadas. Marque ×100 quando a alíquota
              vier em fração (0,009 em vez de 0,9). Texto com "%" nunca é multiplicado.
            </p>
            {GRUPOS.map(({ grupo, campos }) => (
              <fieldset key={grupo} className={styles.group}>
                <legend>{grupo}</legend>
                {campos.map((campo) => {
                  const origem = state.mapeamento[campo.id]
                  return (
                    <div key={campo.id} className={styles.fieldRow}>
                      <SelectField
                        label={campo.obrigatorio ? `${campo.rotulo} *` : campo.rotulo}
                        value={valorOrigem(origem)}
                        options={opcoesColuna}
                        onChange={(value) => trocarOrigem(campo.id, value)}
                        hint={origem.tipo === 'coluna' ? exemplos(origem.coluna) : undefined}
                      />
                      {origem.tipo === 'fixo' && (
                        <TextField
                          label="Valor"
                          value={origem.valor}
                          placeholder="igual para todas as linhas"
                          onChange={(value) => setOrigem(campo.id, { tipo: 'fixo', valor: value })}
                        />
                      )}
                      {campo.tipo === 'percentual' && origem.tipo === 'coluna' && (
                        <label className={styles.check}>
                          <input
                            type="checkbox"
                            checked={origem.fracao}
                            onChange={(event) =>
                              setOrigem(campo.id, { tipo: 'coluna', coluna: origem.coluna, fracao: event.target.checked })
                            }
                          />
                          ×100 (vem em fração)
                        </label>
                      )}
                    </div>
                  )
                })}
              </fieldset>
            ))}
          </section>

          {modeloErro && (
            <p className={styles.warning} role="status">
              <Icon name="warning" size={16} />
              {modeloErro}
            </p>
          )}

          {faltando.length > 0 && (
            <p className={styles.warning} role="status">
              <Icon name="warning" size={16} />
              Falta ligar: {faltando.map((campo) => campo.rotulo).join(', ')}. Escolha a coluna ou um valor fixo para gerar o modelo.
            </p>
          )}

          {resultado && (
            <section className={styles.result} aria-label="Prévia do modelo">
              <div className={styles.stats}>
                <Stat value={resultado.regras.length} label="regras" />
                <Stat value={resultado.ncms.length} label="NCMs" />
                <Stat value={resultado.excecoes.length} label="exceções" />
                <Stat value={resultado.cfops.length} label="CFOPs" />
                <Stat value={resultado.linhasUsadas} label="linhas usadas" />
              </div>

              <div className={styles.icmsOptions}>
                <TextField
                  label="Lojas (ICMS_CFOP)"
                  value={state.lojas}
                  placeholder="ex.: 00 01 — em branco, escolhe na importação"
                  onChange={setLojas}
                />
                <TextField
                  label="Tabelas de ICMS (ICMS_CFOP)"
                  value={state.tabelas}
                  placeholder="ex.: 01 — em branco, escolhe na importação"
                  onChange={setTabelas}
                />
              </div>

              <div className={styles.previewHead}>
                <SegmentedControl
                  label="Aba para pré-visualizar"
                  value={aba}
                  options={[
                    { value: 'regras', label: 'Regras' },
                    { value: 'ncm', label: 'NCM' },
                    { value: 'excecoes', label: 'Exceções' },
                    { value: 'cfop', label: 'ICMS_CFOP' },
                  ]}
                  onChange={setAba}
                />
                <Button variant="primary" icon="download" disabled={!podeBaixar || baixando} onClick={() => void baixar()}>
                  {baixando ? 'Gerando…' : 'Baixar modelo RTC (.xlsx)'}
                </Button>
              </div>

              <PreviewTable previa={previa} />

              {resultado.erros.length > 0 && (
                <IssueList
                  titulo={`${resultado.erros.length} erro(s) — estas linhas ficam de fora`}
                  tom="erro"
                  itens={resultado.erros}
                />
              )}
              {resultado.avisos.length > 0 && (
                <IssueList titulo={`${resultado.avisos.length} aviso(s) — vale conferir`} tom="aviso" itens={resultado.avisos} />
              )}
            </section>
          )}
        </div>
      )}
    </div>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className={styles.stat}>
      <strong>{value.toLocaleString('pt-BR')}</strong>
      <span>{label}</span>
    </div>
  )
}

/** Primeiras linhas da planilha, com a linha de cabeçalho destacada. */
function FontePreview({ rows, linhaCabecalho }: { rows: string[][]; linhaCabecalho: number }) {
  const inicio = Math.max(0, Math.min(linhaCabecalho, rows.length - FONTE_ROWS))
  const trecho = rows.slice(inicio, inicio + FONTE_ROWS)
  if (trecho.length === 0) return null
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <tbody>
          {trecho.map((row, i) => {
            const numero = inicio + i
            return (
              <tr key={numero} className={numero === linhaCabecalho ? styles.headerRow : undefined}>
                <td className={styles.rowNum}>{numero + 1}</td>
                {Array.from({ length: FONTE_COLS }, (_, c) => (
                  <td key={c}>{row[c] ?? ''}</td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function PreviewTable({ previa }: { previa: Previa }) {
  if (previa.total === 0) return <p className={styles.empty}>Nenhuma linha para esta aba.</p>
  const mostradas = previa.linhas.slice(0, PREVIEW_ROWS)
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            {previa.colunas.map((coluna, index) => (
              <th key={index}>{coluna}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {mostradas.map((linha, i) => (
            <tr key={i}>
              {linha.map((celula, c) => (
                <td key={c}>{celula}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {previa.total > mostradas.length && (
        <p className={styles.more}>+ {(previa.total - mostradas.length).toLocaleString('pt-BR')} linhas no arquivo</p>
      )}
    </div>
  )
}

function IssueList({ titulo, tom, itens }: { titulo: string; tom: 'erro' | 'aviso'; itens: { linha: number; mensagem: string }[] }) {
  const mostrados = itens.slice(0, ISSUE_LIMIT)
  return (
    <div className={tom === 'erro' ? styles.issuesErro : styles.issuesAviso}>
      <h3 className={styles.issuesTitle}>{titulo}</h3>
      <ul className={styles.issues}>
        {mostrados.map((item, i) => (
          <li key={i}>
            <strong>Linha {item.linha}:</strong> {item.mensagem}
          </li>
        ))}
      </ul>
      {itens.length > mostrados.length && <p className={styles.more}>+ {itens.length - mostrados.length} …</p>}
    </div>
  )
}
