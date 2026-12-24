# Deploy — GitHub Pages & Supabase

## 1. Frontend no GitHub Pages
O repositório está configurado para `git@github.com:RosanPe/gestao-disponibilidade.git`, logo o `base path` de produção é:

```text
/gestao-disponibilidade/
```

A navegação usa `HashRouter` para compatibilidade total com hospedagem estática no GitHub Pages.

### Variáveis no GitHub (Settings → Secrets and variables → Actions → Variables)
- `VITE_SUPABASE_URL` *(opcional na fase de protótipo)*
- `VITE_SUPABASE_ANON_KEY` *(opcional na fase de protótipo)*

Se não definidas, o build é publicado em **modo DEMONSTRAÇÃO**.

### Ativar GitHub Pages
1. No GitHub, acesse **Settings → Pages**.
2. Em **Source**, selecione **GitHub Actions**.
3. Faça push para a branch `main` (o workflow `.github/workflows/deploy-pages.yml` executará lint, testes, build e deploy).

## 2. Backend no Supabase
```bash
# Vincular projeto Supabase
supabase link --project-ref <SEU_PROJECT_REF>

# Aplicar migrations
supabase db push

# Configurar segredos das Edge Functions (nunca commitar)
supabase secrets set \
  POWER_AUTOMATE_CREATE_URL="<url-fluxo-01-regenerada>" \
  POWER_AUTOMATE_FILES_URL="<url-fluxo-02>" \
  POWER_AUTOMATE_DELETE_URL="<url-fluxo-03>" \
  ALLOWED_EMAIL_DOMAIN="energisa.com.br"

# Publicar Edge Functions
supabase functions deploy submit-availability --no-verify-jwt
supabase functions deploy list-availability
supabase functions deploy get-availability-files
supabase functions deploy get-file-content
supabase functions deploy delete-availability
supabase functions deploy update-availability
supabase functions deploy get-dashboard
supabase functions deploy manage-users
```

> Nota: `submit-availability` recebe envios do portal público (sem sessão administrativa), portanto é publicada com `--no-verify-jwt` e protegida por validação estrita de payload, honeypot e rate-limiting. Todas as demais funções exigem JWT válido de usuário corporativo autorizado.
