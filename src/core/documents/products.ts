/**
 * Produtos dos dados de teste. Todos os NCMs existem na tabela oficial do Siscomex,
 * conferida na versão vigente em 17/12/2026 (Resolução Gecex nº 948/2026).
 */
export const NCM_TABLE_DATE = '17/12/2026'

export interface Product {
  name: string
  ncm: string
  unit: string
  /** Faixa do preço, em reais. */
  price: [from: number, to: number]
}

const product = (ncm: string, name: string, unit: string, from: number, to: number): Product => ({
  ncm,
  name,
  unit,
  price: [from, to],
})

export const PRODUCTS: Product[] = [
  product('02013000', 'Carne bovina desossada resfriada', 'KG', 30, 80),
  product('02071412', 'Coxa com sobrecoxa de frango congelada', 'KG', 9, 18),
  product('04012010', 'Leite UHT integral 1L', 'UN', 4, 8),
  product('04022110', 'Leite em pó integral 400g', 'UN', 14, 25),
  product('04032000', 'Iogurte natural 170g', 'UN', 2, 6),
  product('04051000', 'Manteiga com sal 200g', 'UN', 9, 18),
  product('04061010', 'Queijo mozarela', 'KG', 35, 60),
  product('07031019', 'Cebola', 'KG', 3, 8),
  product('07133319', 'Feijão preto 1kg', 'PC', 6, 12),
  product('08051000', 'Laranja', 'KG', 3, 7),
  product('08081000', 'Maçã', 'KG', 7, 14),
  product('09012100', 'Café torrado e moído 500g', 'PC', 15, 35),
  product('10063021', 'Arroz branco polido 5kg', 'PC', 20, 35),
  product('11010010', 'Farinha de trigo 1kg', 'PC', 4, 8),
  product('15079011', 'Óleo de soja refinado 900ml', 'UN', 6, 11),
  product('15092000', 'Azeite de oliva extra virgem 500ml', 'UN', 28, 60),
  product('17019900', 'Açúcar cristal 5kg', 'PC', 14, 25),
  product('18063210', 'Chocolate em barra 90g', 'UN', 5, 12),
  product('19021900', 'Macarrão espaguete 500g', 'PC', 3, 8),
  product('19053100', 'Biscoito doce recheado 130g', 'PC', 2, 5),
  product('21032010', 'Ketchup 400g', 'UN', 6, 14),
  product('22011000', 'Água mineral sem gás 500ml', 'UN', 1, 4),
  product('22021000', 'Refrigerante de guaraná 2L', 'UN', 6, 12),
  product('22030000', 'Cerveja de malte lata 350ml', 'UN', 3, 7),
  product('22042100', 'Vinho tinto seco 750ml', 'UN', 20, 90),
  product('23091000', 'Ração para cães adultos 10kg', 'PC', 70, 180),
  product('25010020', 'Sal de mesa 1kg', 'PC', 2, 5),
  product('25232910', 'Cimento comum 50kg', 'SC', 30, 48),
  product('27101932', 'Óleo lubrificante para motor 1L', 'UN', 22, 60),
  product('32091010', 'Tinta acrílica branca 18L', 'LT', 180, 450),
  product('33051000', 'Xampu 350ml', 'UN', 10, 30),
  product('33061000', 'Creme dental 90g', 'UN', 3, 12),
  product('34025000', 'Detergente líquido 500ml', 'UN', 2, 5),
  product('39172300', 'Tubo rígido de PVC 100mm 6m', 'BR', 60, 130),
  product('40111000', 'Pneu de automóvel 175/70 R13', 'UN', 250, 480),
  product('48181000', 'Papel higiênico com 12 rolos', 'PC', 12, 30),
  product('48202000', 'Caderno universitário 200 folhas', 'UN', 15, 40),
  product('61091000', 'Camiseta de algodão', 'UN', 25, 80),
  product('62034200', 'Calça jeans masculina de algodão', 'UN', 80, 200),
  product('73181500', 'Parafuso sextavado 8mm', 'UN', 1, 4),
  product('82032010', 'Alicate universal 8"', 'UN', 25, 70),
  product('85171300', 'Smartphone 128GB', 'UN', 800, 3500),
  product('85395200', 'Lâmpada LED 9W', 'UN', 5, 15),
  product('94042100', 'Colchão de espuma casal', 'UN', 400, 1200),
  product('96032100', 'Escova de dentes', 'UN', 4, 15),
  product('96081000', 'Caneta esferográfica azul', 'UN', 1, 4),
]
