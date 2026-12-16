/** Nota fictícia, de homologação, usada pelo botão "Usar exemplo" e pelos testes. */

const item = (number: number, code: string, name: string, ncm: string, quantity: string, price: string, total: string, taxes: string[]) =>
  `<det nItem="${number}"><prod><cProd>${code}</cProd><cEAN>SEM GTIN</cEAN><xProd>${name}</xProd><NCM>${ncm}</NCM><CFOP>5102</CFOP>` +
  `<uCom>UN</uCom><qCom>${quantity}</qCom><vUnCom>${price}</vUnCom><vProd>${total}</vProd><cEANTrib>SEM GTIN</cEANTrib>` +
  `<uTrib>UN</uTrib><qTrib>${quantity}</qTrib><vUnTrib>${price}</vUnTrib><indTot>1</indTot></prod><imposto>` +
  `<ICMS><ICMS00><orig>0</orig><CST>00</CST><modBC>3</modBC><vBC>${total}</vBC><pICMS>18.00</pICMS><vICMS>${taxes[0]}</vICMS></ICMS00></ICMS>` +
  `<PIS><PISAliq><CST>01</CST><vBC>${total}</vBC><pPIS>1.65</pPIS><vPIS>${taxes[1]}</vPIS></PISAliq></PIS>` +
  `<COFINS><COFINSAliq><CST>01</CST><vBC>${total}</vBC><pCOFINS>7.60</pCOFINS><vCOFINS>${taxes[2]}</vCOFINS></COFINSAliq></COFINS></imposto></det>`

const address = (tag: string) =>
  `<${tag}><xLgr>RUA DE EXEMPLO</xLgr><nro>100</nro><xBairro>CENTRO</xBairro><cMun>3550308</cMun><xMun>SAO PAULO</xMun><UF>SP</UF><CEP>01001000</CEP><cPais>1058</cPais><xPais>BRASIL</xPais></${tag}>`

export const EXAMPLE_XML =
  '<?xml version="1.0" encoding="UTF-8"?><NFe xmlns="http://www.portalfiscal.inf.br/nfe">' +
  '<infNFe Id="NFe35261211222333000181550010000012341481516234" versao="4.00"><ide><cUF>35</cUF><cNF>48151623</cNF>' +
  '<natOp>VENDA DE MERCADORIA</natOp><mod>55</mod><serie>1</serie><nNF>1234</nNF><dhEmi>2026-12-01T10:30:00-03:00</dhEmi>' +
  '<tpNF>1</tpNF><idDest>1</idDest><cMunFG>3550308</cMunFG><tpImp>1</tpImp><tpEmis>1</tpEmis><cDV>4</cDV><tpAmb>2</tpAmb>' +
  '<finNFe>1</finNFe><indFinal>1</indFinal><indPres>1</indPres><procEmi>0</procEmi><verProc>1.0</verProc></ide>' +
  `<emit><CNPJ>11222333000181</CNPJ><xNome>EMPRESA DE EXEMPLO LTDA</xNome>${address('enderEmit')}<IE>111111111111</IE><CRT>3</CRT></emit>` +
  `<dest><CNPJ>11444777000161</CNPJ><xNome>NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL</xNome>${address('enderDest')}<indIEDest>9</indIEDest></dest>` +
  item(1, '00807', 'PARAFUSO SEXTAVADO', '73181500', '10.0000', '12.5000', '125.00', ['22.50', '2.06', '9.50']) +
  item(2, '13941', 'DISJUNTOR 20A', '85362000', '4.0000', '30.0000', '120.00', ['21.60', '1.98', '9.12']) +
  '<total><ICMSTot><vBC>245.00</vBC><vICMS>44.10</vICMS><vICMSDeson>0.00</vICMSDeson><vFCP>0.00</vFCP><vBCST>0.00</vBCST>' +
  '<vST>0.00</vST><vFCPST>0.00</vFCPST><vFCPSTRet>0.00</vFCPSTRet><vProd>245.00</vProd><vFrete>0.00</vFrete><vSeg>0.00</vSeg>' +
  '<vDesc>0.00</vDesc><vII>0.00</vII><vIPI>0.00</vIPI><vIPIDevol>0.00</vIPIDevol><vPIS>4.04</vPIS><vCOFINS>18.62</vCOFINS>' +
  '<vOutro>0.00</vOutro><vNF>245.00</vNF></ICMSTot></total><transp><modFrete>9</modFrete></transp>' +
  '<pag><detPag><tPag>01</tPag><vPag>245.00</vPag></detPag></pag></infNFe></NFe>'
