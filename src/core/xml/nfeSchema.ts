import { XmlBufferInputProvider, XmlDocument, XmlLibError, xmlRegisterInputProvider, XsdValidator } from 'libxml2-wasm'

/*
 * Esquema oficial da NF-e e da NFC-e 4.00. É pesado: importe este arquivo só com
 * import(), para ele não atrasar a abertura da página.
 *
 * Os .xsd são os do Portal da NF-e, sem alteração. Para atualizar, baixe o pacote em
 * https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=BMPFMBoln3w%3D
 * e substitua os arquivos da pasta schemas.
 */
const FILES = import.meta.glob<string>('./schemas/*.xsd', { query: '?raw', import: 'default', eager: true })

/** Uma raiz só para os três formatos: nota avulsa, nota autorizada e lote. */
const ENTRY = `<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns="http://www.portalfiscal.inf.br/nfe"
  targetNamespace="http://www.portalfiscal.inf.br/nfe" elementFormDefault="qualified">
  <xs:include schemaLocation="leiauteNFe_v4.00.xsd"/>
  <xs:element name="NFe" type="TNFe"/>
  <xs:element name="nfeProc" type="TNfeProc"/>
  <xs:element name="enviNFe" type="TEnviNFe"/>
</xs:schema>`

export interface SchemaError {
  message: string
  line: number
}

let validator: XsdValidator | undefined

function loadValidator(): XsdValidator {
  const encoder = new TextEncoder()
  const buffers = Object.entries(FILES).map(([path, text]) => [path.split('/').at(-1)!, encoder.encode(text)])
  xmlRegisterInputProvider(new XmlBufferInputProvider(Object.fromEntries(buffers)))
  const schema = XmlDocument.fromString(ENTRY, { url: 'nfe.xsd' })
  try {
    return XsdValidator.fromDoc(schema)
  } finally {
    schema.dispose()
  }
}

/** Erros do XML, na ordem em que aparecem. Com `useSchema` falso, confere só se ele é bem formado. */
export function validateXml(xml: string, useSchema: boolean): SchemaError[] {
  let document: XmlDocument | undefined
  try {
    document = XmlDocument.fromString(xml)
    if (useSchema) (validator ??= loadValidator()).validate(document)
    return []
  } catch (error) {
    if (!(error instanceof XmlLibError) || !error.details.length) throw error
    return error.details.map(({ message, line }) => ({ message, line }))
  } finally {
    document?.dispose()
  }
}
