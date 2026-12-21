# ToolKit no servidor da empresa

Passo a passo para instalar o ToolKit em um servidor Linux com nginx. São três partes:

1. O site, que é só um conjunto de arquivos.
2. O serviço do banco, que faz o botão **Executar** do **Gerar SQL** e dos **Modelos de script** funcionar, e as sugestões de tabelas e colunas.
3. O link da planilha de **Versões**.

O serviço é um arquivo só, `toolkit-api.mjs`, sem dependências. Ele precisa do Node.js 18 ou mais recente no servidor. Para conferir a versão, rode `node -v`.

## 1. Gerar os arquivos

Em um computador com Node.js e uma cópia do projeto:

```bash
npm ci
npm run build       # o site, em dist/
npm run build:api   # o serviço, em dist-server/toolkit-api.mjs
```

O link da planilha de **Versões** entra no build do site. Para isso, crie na pasta do projeto o arquivo `.env.production.local` com esta linha:

```
VITE_RELEASES_URL=https://docs.google.com/spreadsheets/d/.../edit?usp=sharing
```

Esse arquivo não vai para o GitHub. Na planilha, o compartilhamento precisa estar em "Qualquer pessoa com o link pode ver". Sem o link, a ferramenta Versões não aparece no menu.

## 2. Criar o usuário do banco, só de leitura

Peça a quem administra o PostgreSQL para rodar estes comandos no banco de **teste**, com um usuário administrador:

```sql
CREATE ROLE toolkit LOGIN;
ALTER ROLE toolkit SET default_transaction_read_only = on;
GRANT CONNECT ON DATABASE nome_do_banco_de_teste TO toolkit;
GRANT USAGE ON SCHEMA public TO toolkit;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO toolkit;
```

Para definir a senha, use o `psql`. Assim ela não fica gravada no histórico de comandos:

```
\password toolkit
```

O `GRANT SELECT` vale para as tabelas que já existem. Se o banco ganhar tabelas novas, rode o `GRANT` de novo. Se a conexão for recusada com "no pg_hba.conf entry", libere o usuário `toolkit` vindo de `127.0.0.1` no `pg_hba.conf`.

Para limitar o que o ToolKit enxerga, troque o `GRANT SELECT ON ALL TABLES` por um `GRANT SELECT ON nome_da_tabela`, um para cada tabela liberada.

## 3. Instalar o serviço

Copie o `toolkit-api.mjs` para o servidor e crie a configuração:

```bash
sudo mkdir -p /opt/toolkit /etc/toolkit
sudo cp toolkit-api.mjs /opt/toolkit/
sudo nano /etc/toolkit/api.env
sudo chmod 600 /etc/toolkit/api.env
```

Conteúdo do `/etc/toolkit/api.env`:

```
PGHOST=127.0.0.1
PGPORT=5432
PGDATABASE=nome_do_banco_de_teste
PGUSER=toolkit
PGPASSWORD=a_senha_do_usuario_toolkit
TOOLKIT_MAX_ROWS=1000
TOOLKIT_TIMEOUT=15
```

| Variável | Para que serve | Padrão |
| --- | --- | --- |
| `PGHOST`, `PGPORT` | Onde está o PostgreSQL | `127.0.0.1`, `5432` |
| `PGDATABASE`, `PGUSER`, `PGPASSWORD` | Banco, usuário e senha (obrigatórios) | |
| `TOOLKIT_MAX_ROWS` | Linhas devolvidas, no máximo (até 50.000) | `1000` |
| `TOOLKIT_TIMEOUT` | Segundos até o banco cancelar a consulta (até 120) | `15` |
| `TOOLKIT_API_PORT` | Porta do serviço, só dentro do servidor | `8787` |
| `TOOLKIT_HOSTS` | Nomes do servidor, além do IP, separados por vírgula, ex.: `toolkit.empresa.local` | |

Crie o arquivo `/etc/systemd/system/toolkit-api.service`. Se o `command -v node` mostrar outro caminho, troque o `/usr/bin/node`:

```ini
[Unit]
Description=ToolKit - serviço do banco
After=network.target postgresql.service

[Service]
ExecStart=/usr/bin/node /opt/toolkit/toolkit-api.mjs
EnvironmentFile=/etc/toolkit/api.env
DynamicUser=yes
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now toolkit-api
sudo systemctl status toolkit-api
```

Para conferir, rode `curl -s http://127.0.0.1:8787/api/status`. Deve aparecer o nome do banco.

## 4. Ligar o serviço ao site no nginx

No arquivo do site, por exemplo `/etc/nginx/conf.d/toolkit.conf`, acrescente o bloco `location /api/`:

```nginx
server {
    listen 8080;
    root /var/www/toolkit;
    index index.html;

    location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable"; }
    location = /index.html { add_header Cache-Control "no-cache"; }

    location /api/ {
        proxy_pass http://127.0.0.1:8787;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 150s;
    }
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

O `proxy_set_header Host $host` é necessário. O serviço só aceita pedidos feitos pelo IP do servidor, por `localhost` ou pelos nomes de `TOOLKIT_HOSTS`.

## Segurança

- **Só leitura, em três camadas.** O usuário do banco só tem `SELECT`. Toda consulta roda em uma transação somente leitura. Cada pedido aceita um comando só, sem um segundo comando depois do ponto e vírgula.
- **Limites.** A consulta é cancelada pelo próprio banco depois de `TOOLKIT_TIMEOUT` segundos. Volta no máximo `TOOLKIT_MAX_ROWS` linhas, e rodam no máximo 4 consultas ao mesmo tempo.
- **A senha fica só no servidor**, em `/etc/toolkit/api.env`. Ela não vai para o site, para o navegador nem para o GitHub.
- **O serviço só escuta dentro do servidor** (`127.0.0.1`). Quem vem da rede passa pelo nginx.
- **Pedidos de outros sites são recusados.** O serviço exige JSON e confere o nome do servidor. Isso impede que uma página de fora use o navegador de alguém da empresa para consultar o banco.
- **A lista de tabelas e colunas** (`/api/schema`) só traz o que o usuário do banco pode ler, sem nenhum dado. Ela alimenta as sugestões do **Gerar SQL** e fica guardada por 10 minutos; uma tabela nova aparece depois desse tempo, ou ao reiniciar o serviço.
- **Qualquer pessoa da rede que abre o ToolKit pode consultar.** Por isso, use o banco de teste e libere só as tabelas necessárias.

## Registro e problemas

Cada consulta fica registrada com o horário, o IP de quem pediu, o resultado e o começo do SQL:

```bash
journalctl -u toolkit-api -f
```

| O que aparece | O que fazer |
| --- | --- |
| O botão Executar não aparece | Confira se `curl http://IP:8080/api/status` responde com JSON. Se não responder, confira o serviço (`systemctl status toolkit-api`) e o bloco `location /api/` do nginx. |
| "O banco recusou a conexão: password authentication failed" | A senha em `/etc/toolkit/api.env` não confere. Corrija e rode `sudo systemctl restart toolkit-api`. |
| "no pg_hba.conf entry" | Libere o usuário `toolkit` no `pg_hba.conf` do PostgreSQL. |
| "O usuário do ToolKit não tem permissão para ler isso" | Falta um `GRANT SELECT` para essa tabela. |
| "Endereço não reconhecido pelo serviço" | Acrescente o nome usado no navegador em `TOOLKIT_HOSTS` e confira o `proxy_set_header Host $host`. |

## Atualizar

Gere os arquivos de novo e substitua no servidor:

```bash
sudo rm -rf /var/www/toolkit/* && sudo tar -xzf /tmp/toolkit.tar.gz -C /var/www/toolkit
sudo cp toolkit-api.mjs /opt/toolkit/ && sudo systemctl restart toolkit-api
```
