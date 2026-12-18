/**
 * Produtos dos dados de teste. Todos os NCMs existem na tabela oficial do Siscomex,
 * conferida na versão vigente em 17/12/2026 (Resolução Gecex nº 948/2026).
 * Não há marcas: o que muda de um produto para outro é o tamanho, o sabor, o modelo e a embalagem.
 */
export const NCM_TABLE_DATE = '17/12/2026'

export const PRODUCT_GROUPS = [
  'Alimentos',
  'Hortifrúti',
  'Carnes e frios',
  'Laticínios',
  'Bebidas',
  'Limpeza',
  'Higiene e beleza',
  'Construção',
  'Elétrica',
  'Ferramentas e ferragens',
  'Autopeças',
  'Papelaria',
  'Vestuário e calçados',
  'Eletrônicos e informática',
  'Casa e utilidades',
  'Pet',
] as const

export type ProductGroup = (typeof PRODUCT_GROUPS)[number]

export interface Product {
  name: string
  ncm: string
  unit: string
  group: ProductGroup
  /** Faixa do preço, em reais. */
  price: [from: number, to: number]
}

/** Um produto e as variações dele, como "Refrigerante" em lata, 600ml e 2L. */
interface Template {
  group: ProductGroup
  ncm: string
  name: string
  unit: string
  price: [number, number]
  /** "lata 350ml:0.45|2L": o nome de cada variação e quanto o preço dela vale perto do original. */
  variants: string
}

const TEMPLATES: Template[] = []

const add = (group: ProductGroup, rows: [ncm: string, name: string, unit: string, from: number, to: number, variants?: string][]) =>
  rows.forEach(([ncm, name, unit, from, to, variants = '']) =>
    TEMPLATES.push({ group, ncm, name, unit, price: [from, to], variants }),
  )

add('Alimentos', [
  ['10063021', 'Arroz branco tipo 1', 'PC', 20, 35, '1kg:0.22|2kg:0.42|5kg'],
  ['10063011', 'Arroz parboilizado tipo 1', 'PC', 20, 34, '1kg:0.22|5kg'],
  ['07133319', 'Feijão preto', 'PC', 6, 12, '1kg|2kg:1.9'],
  ['07133399', 'Feijão carioca', 'PC', 6, 12, '1kg|2kg:1.9'],
  ['11010010', 'Farinha de trigo', 'PC', 4, 8, '1kg|5kg:4.4'],
  ['11022000', 'Fubá mimoso', 'PC', 3, 7, '500g:0.6|1kg'],
  ['19021900', 'Macarrão', 'PC', 3, 8, 'espaguete 500g|parafuso 500g|penne 500g|talharim 500g|ave-maria 500g|espaguete 1kg:1.8'],
  ['19023000', 'Macarrão instantâneo 85g', 'PC', 1, 4, 'galinha|carne|legumes|calabresa'],
  ['17019900', 'Açúcar', 'PC', 14, 25, 'cristal 1kg:0.22|cristal 5kg|refinado 1kg:0.25|refinado 5kg:1.1'],
  ['09012100', 'Café torrado e moído', 'PC', 15, 35, 'tradicional 250g:0.55|tradicional 500g|extraforte 250g:0.6|extraforte 500g:1.05'],
  ['21011110', 'Café solúvel', 'UN', 12, 30, '50g:0.55|100g|200g:1.8'],
  ['15079011', 'Óleo de soja', 'UN', 6, 11, '900ml'],
  ['15092000', 'Azeite de oliva extra virgem', 'UN', 28, 60, '250ml:0.55|500ml'],
  ['25010020', 'Sal refinado', 'PC', 2, 5, '1kg'],
  ['19053100', 'Biscoito', 'PC', 2, 6, 'recheado de chocolate 130g|recheado de morango 130g|maisena 200g:1.2|wafer de chocolate 140g'],
  ['19059020', 'Biscoito', 'PC', 3, 7, 'cream cracker 400g|água e sal 400g|integral 200g:0.8'],
  ['18063210', 'Chocolate em barra 90g', 'UN', 5, 12, 'ao leite|meio amargo|branco|com amendoim'],
  ['18061000', 'Achocolatado em pó', 'UN', 6, 14, '400g|800g:1.8'],
  ['21032010', 'Ketchup', 'UN', 6, 14, '400g|1kg:2'],
  ['21039011', 'Maionese', 'UN', 5, 12, '250g:0.6|500g'],
  ['20029000', 'Molho de tomate', 'UN', 2, 6, 'tradicional 340g|manjericão 340g|extrato 340g:1.2'],
  ['20057000', 'Azeitona verde em conserva', 'UN', 6, 15, '200g|500g:2.2'],
  ['16041310', 'Sardinha em lata 125g', 'UN', 4, 9, 'em óleo|ao molho de tomate'],
  ['16041410', 'Atum em lata 170g', 'UN', 7, 16, 'ralado|em pedaços'],
  ['04090000', 'Mel de abelha', 'UN', 18, 40, '300g:0.65|500g'],
  ['20079990', 'Geleia 230g', 'UN', 8, 18, 'de morango|de uva|de goiaba'],
  ['12024200', 'Amendoim cru sem casca', 'PC', 6, 14, '500g|1kg:1.9'],
  ['11041200', 'Aveia em flocos', 'UN', 4, 10, 'finos 200g|regulares 500g:2'],
  ['19041000', 'Cereal matinal', 'UN', 9, 20, 'de milho 300g|de chocolate 300g|integral 500g:1.5'],
  ['04072100', 'Ovos de galinha', 'DZ', 8, 16, 'brancos|vermelhos:1.15|caipira:1.4'],
  ['09030010', 'Erva-mate para chimarrão', 'PC', 12, 25, '1kg'],
])

add('Hortifrúti', [
  ['07031019', 'Cebola', 'KG', 3, 8, 'branca|roxa:1.3'],
  ['07019000', 'Batata', 'KG', 3, 8, 'inglesa|asterix:1.2'],
  ['07020000', 'Tomate', 'KG', 4, 10, 'italiano|salada|cereja:2'],
  ['07061000', 'Cenoura', 'KG', 3, 7, ''],
  ['08039000', 'Banana', 'KG', 3, 8, 'nanica|prata:1.2|maçã:1.4'],
  ['08051000', 'Laranja', 'KG', 3, 7, 'pera|lima:1.2|bahia:1.3'],
  ['08081000', 'Maçã', 'KG', 7, 14, 'gala|fuji:1.1'],
  ['08061000', 'Uva', 'KG', 9, 20, 'itália|niágara:0.8|sem semente:1.4'],
  ['08045020', 'Manga', 'KG', 5, 12, 'palmer|tommy'],
  ['08071100', 'Melancia', 'KG', 2, 5, ''],
  ['07051100', 'Alface', 'UN', 2, 5, 'crespa|americana:1.3'],
])

add('Carnes e frios', [
  ['02013000', 'Carne bovina resfriada', 'KG', 30, 80, 'alcatra|patinho:0.9|contrafilé|acém:0.7|maminha|picanha:1.4'],
  ['02023000', 'Carne bovina moída congelada', 'KG', 25, 45, ''],
  ['02071300', 'Frango resfriado', 'KG', 12, 25, 'peito|filé de peito:1.3|asa'],
  ['02071412', 'Coxa com sobrecoxa de frango congelada', 'KG', 9, 18, ''],
  ['02032900', 'Carne suína congelada', 'KG', 15, 35, 'lombo|costela|pernil:0.85'],
  ['16010000', 'Linguiça', 'KG', 15, 35, 'toscana|calabresa defumada|de frango:0.85'],
  ['16024900', 'Presunto cozido fatiado', 'KG', 30, 60, ''],
  ['03046100', 'Filé de tilápia congelado', 'KG', 35, 70, ''],
])

add('Laticínios', [
  ['04012010', 'Leite UHT integral', 'UN', 4, 8, '1L'],
  ['04011010', 'Leite UHT desnatado', 'UN', 4, 8, '1L'],
  ['04022110', 'Leite em pó integral', 'UN', 14, 25, '400g|800g:1.9'],
  ['04029900', 'Leite condensado', 'UN', 5, 10, '395g'],
  ['04032000', 'Iogurte', 'UN', 2, 6, 'natural 170g|morango 170g|grego 100g:1.2|morango 900g:3'],
  ['04051000', 'Manteiga com sal', 'UN', 9, 18, '200g|500g:2.3'],
  ['04061010', 'Queijo mozarela', 'KG', 35, 60, ''],
  ['04069030', 'Queijo prato', 'KG', 38, 65, ''],
  ['04061090', 'Requeijão cremoso', 'UN', 6, 12, '200g|400g:1.8'],
])

add('Bebidas', [
  ['22011000', 'Água mineral', 'UN', 1, 4, 'sem gás 500ml|com gás 500ml:1.1|sem gás 1,5L:1.7'],
  ['22021000', 'Refrigerante', 'UN', 6, 12, 'guaraná 2L|cola 2L|laranja 2L|limão 2L|guaraná lata 350ml:0.4|cola lata 350ml:0.4|cola 600ml:0.6'],
  ['22029900', 'Néctar de fruta 1L', 'UN', 5, 11, 'uva|laranja|pêssego|maracujá'],
  ['22029900', 'Bebida energética', 'UN', 6, 14, 'lata 250ml|lata 473ml:1.6'],
  ['22029100', 'Cerveja sem álcool', 'UN', 3, 7, 'lata 350ml'],
  ['22030000', 'Cerveja', 'UN', 3, 9, 'lata 350ml|long neck 330ml:1.2|garrafa 600ml:1.5'],
  ['22042100', 'Vinho', 'UN', 20, 90, 'tinto seco 750ml|tinto suave 750ml:0.8|branco seco 750ml|rosé 750ml'],
  ['22084000', 'Cachaça', 'UN', 15, 60, '1L|envelhecida 700ml:1.6'],
  ['22086000', 'Vodka', 'UN', 25, 90, '1L'],
  ['20091200', 'Suco de laranja integral', 'UN', 9, 18, '1L'],
])

add('Limpeza', [
  ['34025000', 'Detergente lava-louças', 'UN', 2, 5, 'neutro 500ml|limão 500ml|coco 500ml'],
  ['34025000', 'Sabão em pó', 'PC', 12, 30, '800g|1,6kg:1.8'],
  ['34025000', 'Sabão líquido para roupas', 'UN', 20, 45, '3L'],
  ['34011190', 'Sabão em barra', 'PC', 6, 14, 'com 5 unidades de 200g'],
  ['38099190', 'Amaciante de roupas', 'UN', 8, 20, '2L|5L:2.2'],
  ['28289011', 'Água sanitária', 'UN', 3, 8, '1L|2L:1.7'],
  ['38089419', 'Desinfetante', 'UN', 5, 12, 'lavanda 2L|eucalipto 2L|pinho 2L|lavanda 500ml:0.35'],
  ['34054000', 'Saponáceo cremoso', 'UN', 5, 11, '300ml'],
  ['73231000', 'Lã de aço', 'PC', 2, 5, 'com 8 unidades'],
  ['48181000', 'Papel higiênico', 'PC', 12, 30, 'folha simples com 12 rolos|folha dupla com 12 rolos:1.3|folha dupla com 4 rolos:0.45'],
  ['48182000', 'Papel toalha', 'PC', 4, 9, 'com 2 rolos'],
  ['39232190', 'Saco de lixo', 'PC', 5, 15, '30L com 50 unidades|50L com 30 unidades|100L com 10 unidades'],
])

add('Higiene e beleza', [
  ['33051000', 'Xampu', 'UN', 10, 30, 'cabelos normais 350ml|anticaspa 200ml|cabelos cacheados 350ml'],
  ['33059000', 'Condicionador', 'UN', 10, 30, 'cabelos normais 350ml|cabelos cacheados 350ml'],
  ['33061000', 'Creme dental', 'UN', 3, 12, '90g|com flúor 180g:1.8|branqueador 70g:1.3'],
  ['34011190', 'Sabonete em barra 90g', 'UN', 2, 5, 'erva-doce|aveia|glicerina|antibacteriano:1.3'],
  ['33072010', 'Desodorante roll-on 50ml', 'UN', 8, 20, 'masculino|feminino|sem perfume'],
  ['33049910', 'Creme hidratante', 'UN', 12, 35, '200ml|400ml:1.7'],
  ['96032100', 'Escova de dentes', 'UN', 4, 15, 'macia|média|infantil'],
  ['96190000', 'Fralda descartável', 'PC', 35, 80, 'P com 40|M com 36|G com 30|XG com 26'],
  ['96190000', 'Absorvente', 'PC', 4, 12, 'com abas 8 unidades|noturno 8 unidades:1.3'],
  ['82121020', 'Aparelho de barbear descartável', 'PC', 6, 20, 'com 2 unidades|com 4 unidades:1.8'],
  ['33030020', 'Colônia', 'UN', 30, 120, '100ml'],
])

add('Construção', [
  ['25232910', 'Cimento CP II', 'SC', 30, 48, '50kg|25kg:0.55'],
  ['25222000', 'Cal hidratada', 'SC', 12, 25, '20kg'],
  ['25051000', 'Areia média', 'M3', 120, 220, ''],
  ['25171000', 'Pedra brita 1', 'M3', 130, 240, ''],
  ['72142000', 'Vergalhão CA-50 barra 12m', 'BR', 25, 70, '6,3mm:0.6|8mm|10mm:1.5|12,5mm:2.3'],
  ['68101100', 'Bloco de concreto', 'UN', 3, 7, '14x19x39|19x19x39:1.3|9x19x39:0.75'],
  ['69041000', 'Tijolo cerâmico', 'UN', 1, 3, '6 furos|8 furos:1.2'],
  ['69072100', 'Piso cerâmico', 'M2', 30, 90, '45x45|60x60:1.3|porcelanato 60x60:1.8'],
  ['32091010', 'Tinta acrílica', 'LT', 180, 450, 'branca 18L|cinza 18L|branca 3,6L:0.25|palha 3,6L:0.25'],
  ['39172300', 'Tubo de PVC barra 6m', 'BR', 60, 130, '100mm|50mm:0.45|25mm:0.2'],
  ['39174090', 'Conexão de PVC 25mm', 'UN', 1, 4, 'joelho 90°|luva|tê'],
  ['39251000', "Caixa d'água de polietileno", 'UN', 250, 700, '500L:0.65|1000L'],
  ['68091100', 'Placa de gesso para drywall', 'UN', 35, 70, ''],
])

add('Elétrica', [
  ['85395200', 'Lâmpada LED', 'UN', 5, 15, '9W|12W:1.2|15W:1.5'],
  ['85444900', 'Cabo flexível rolo 100m', 'RL', 120, 400, '1,5mm:0.6|2,5mm|4mm:1.6'],
  ['85365090', 'Interruptor', 'UN', 6, 18, 'simples|paralelo:1.3'],
  ['85366990', 'Tomada 2P+T', 'UN', 7, 20, '10A|20A:1.2'],
  ['85362000', 'Disjuntor', 'UN', 12, 60, 'unipolar 20A|unipolar 32A|bipolar 40A:2.2'],
  ['85061019', 'Pilha alcalina', 'PC', 10, 25, 'AA com 4|AAA com 4'],
])

add('Ferramentas e ferragens', [
  ['73181500', 'Parafuso sextavado', 'UN', 1, 4, '8mm|10mm:1.4|1/4":0.9'],
  ['73181600', 'Porca sextavada', 'UN', 1, 2, '8mm|10mm'],
  ['73170090', 'Prego com cabeça', 'KG', 12, 25, '17x27|18x30|15x15'],
  ['82032010', 'Alicate universal', 'UN', 25, 70, '6":0.8|8"'],
  ['82054000', 'Chave de fenda', 'UN', 8, 25, '1/4x6|3/16x4:0.8|Phillips 1/8x5'],
  ['82052000', 'Martelo de unha', 'UN', 25, 70, '23mm:0.8|27mm'],
  ['82041100', 'Chave combinada', 'UN', 10, 35, '10mm|13mm|17mm:1.3'],
  ['82011000', 'Pá de bico com cabo', 'UN', 35, 80, ''],
  ['83011000', 'Cadeado', 'UN', 15, 60, '30mm:0.6|40mm|50mm:1.4'],
  ['84672100', 'Furadeira de impacto', 'UN', 180, 450, '550W:0.8|650W|800W:1.3'],
])

add('Autopeças', [
  ['40111000', 'Pneu de automóvel', 'UN', 250, 480, '175/70 R13|185/65 R14:1.15|195/55 R15:1.35'],
  ['27101932', 'Óleo lubrificante para motor 1L', 'UN', 22, 60, '5W30|15W40|20W50'],
  ['87083090', 'Pastilha de freio', 'JG', 60, 180, 'dianteira|traseira:0.9'],
  ['84212300', 'Filtro de óleo', 'UN', 18, 45, ''],
  ['84213100', 'Filtro de ar do motor', 'UN', 25, 70, ''],
  ['85111000', 'Vela de ignição', 'UN', 15, 45, ''],
  ['87088000', 'Amortecedor', 'UN', 150, 450, 'dianteiro|traseiro:0.85'],
  ['40103900', 'Correia dentada', 'UN', 60, 180, ''],
  ['38200000', 'Aditivo para radiador', 'UN', 15, 35, '1L'],
  ['38190000', 'Fluido de freio DOT 4', 'UN', 18, 40, '500ml'],
  ['85071010', 'Bateria automotiva', 'UN', 350, 800, '45Ah:0.8|60Ah|70Ah:1.2'],
  ['70091000', 'Espelho retrovisor', 'UN', 80, 250, 'lado esquerdo|lado direito'],
])

add('Papelaria', [
  ['48202000', 'Caderno universitário', 'UN', 15, 40, '200 folhas|96 folhas:0.45|10 matérias:1.3'],
  ['96081000', 'Caneta esferográfica', 'UN', 1, 4, 'azul|preta|vermelha'],
  ['96091000', 'Lápis preto nº 2', 'UN', 1, 3, ''],
  ['48025610', 'Papel sulfite A4', 'PC', 25, 45, '500 folhas'],
  ['40169200', 'Borracha escolar', 'UN', 1, 4, ''],
  ['82141000', 'Apontador com depósito', 'UN', 2, 8, ''],
  ['35061090', 'Cola branca', 'UN', 3, 9, '90g|500g:3'],
  ['39261000', 'Régua de plástico', 'UN', 2, 6, '30cm'],
  ['48191000', 'Caixa de papelão', 'UN', 4, 12, 'pequena|média:1.4|grande:1.9'],
])

add('Vestuário e calçados', [
  ['61091000', 'Camiseta de algodão', 'UN', 25, 80, 'branca P|branca M|branca G|preta M|preta G|azul GG'],
  ['62034200', 'Calça jeans masculina', 'UN', 80, 200, '38|40|42|44'],
  ['62046200', 'Calça jeans feminina', 'UN', 80, 200, '36|38|40|42'],
  ['61102000', 'Blusa de moletom', 'UN', 60, 160, 'P|M|G|GG'],
  ['61159500', 'Meia de algodão', 'PR', 8, 20, 'cano curto|cano médio'],
  ['64041100', 'Tênis esportivo', 'PR', 120, 400, '38|40|42|44'],
  ['64022000', 'Chinelo de borracha', 'PR', 15, 45, '35/36|37/38|39/40|41/42'],
])

add('Eletrônicos e informática', [
  ['85171300', 'Smartphone', 'UN', 800, 3500, '64GB:0.7|128GB|256GB:1.4'],
  ['84713012', 'Notebook', 'UN', 2500, 6500, '8GB 256GB SSD|16GB 512GB SSD:1.4'],
  ['85285200', 'Monitor Full HD', 'UN', 600, 1400, '21,5":0.85|24"|27":1.4'],
  ['85287200', 'Televisor LED', 'UN', 1500, 4500, '43"|50":1.3|55":1.6'],
  ['84716053', 'Mouse', 'UN', 25, 120, 'óptico USB|sem fio:1.6'],
  ['84716052', 'Teclado ABNT2', 'UN', 40, 180, 'USB|sem fio:1.5'],
  ['85183000', 'Fone de ouvido', 'UN', 30, 300, 'com fio:0.4|bluetooth'],
  ['85444200', 'Cabo', 'UN', 15, 50, 'USB-C 1m|HDMI 2m:1.3'],
  ['85235110', 'Pen drive', 'UN', 25, 80, '32GB|64GB:1.4|128GB:2'],
])

add('Casa e utilidades', [
  ['94042100', 'Colchão de espuma', 'UN', 400, 1200, 'solteiro:0.6|casal'],
  ['94036000', 'Móvel de madeira', 'UN', 400, 1500, 'mesa de jantar 4 lugares|rack para TV:0.7|cômoda com 4 gavetas:0.9'],
  ['76151000', 'Panela de alumínio', 'UN', 40, 120, '20cm|24cm:1.3|frigideira antiaderente 24cm:1.1'],
  ['39241000', 'Utensílio de plástico', 'UN', 6, 25, 'pote 1L|jarra 2L:1.3|escorredor de louça:2'],
  ['63026000', 'Toalha de algodão', 'UN', 25, 70, 'de banho|de rosto:0.45'],
  ['63022100', 'Jogo de cama 4 peças', 'JG', 90, 250, 'solteiro:0.7|casal'],
  ['85165000', 'Forno de micro-ondas', 'UN', 500, 1000, '20L|30L:1.3'],
  ['95030099', 'Brinquedo', 'UN', 25, 150, 'carrinho|boneca|quebra-cabeça 500 peças:0.8'],
])

add('Pet', [
  ['23091000', 'Ração', 'PC', 70, 180, 'cães adultos 10kg|cães filhotes 3kg:0.35|gatos adultos 3kg:0.4|gatos castrados 10kg:1.1'],
  ['25081000', 'Areia higiênica para gatos', 'PC', 12, 30, '4kg'],
  ['42010090', 'Coleira para cães', 'UN', 15, 50, 'P|M|G:1.2'],
])

/** Itens vendidos também em caixa ou fardo, com outro código, outra unidade e preço de atacado. */
const PACKS: Partial<Record<ProductGroup, { label: string; unit: string; quantity: number }>> = {
  Alimentos: { label: 'caixa com 12', unit: 'CX', quantity: 12 },
  Laticínios: { label: 'caixa com 12', unit: 'CX', quantity: 12 },
  Bebidas: { label: 'fardo com 6', unit: 'FD', quantity: 6 },
  Limpeza: { label: 'caixa com 12', unit: 'CX', quantity: 12 },
  'Higiene e beleza': { label: 'caixa com 12', unit: 'CX', quantity: 12 },
  Papelaria: { label: 'caixa com 12', unit: 'CX', quantity: 12 },
}

const round = (value: number) => Math.max(1, Math.round(value))

function expand({ group, ncm, name, unit, price, variants }: Template): Product[] {
  const options = variants ? variants.split('|') : ['']
  const single = options.map((option): Product => {
    const [label, factor = '1'] = option.split(/:(?=[\d.]+$)/)
    const scale = Number(factor)
    return { group, ncm, unit, name: label ? `${name} ${label}` : name, price: [round(price[0] * scale), round(price[1] * scale) + 1] }
  })
  const pack = PACKS[group]
  if (!pack || unit === 'KG' || unit === 'DZ') return single
  // No atacado, a caixa sai um pouco mais barata que as unidades separadas.
  const packed = single.map((product): Product => ({
    ...product,
    name: `${product.name} - ${pack.label}`,
    unit: pack.unit,
    price: [round(product.price[0] * pack.quantity * 0.9), round(product.price[1] * pack.quantity * 0.9)],
  }))
  return [...single, ...packed]
}

/** Todos os produtos, um de cada combinação de variação e embalagem. */
export const PRODUCTS: Product[] = TEMPLATES.flatMap(expand)

/** Um NCM de cada, com o nome do primeiro produto que o usa, para "O que gerar: NCM". */
export const NCMS: Product[] = [
  ...new Map(TEMPLATES.map((template) => [template.ncm, { ...expand(template)[0], name: template.name }])).values(),
]
