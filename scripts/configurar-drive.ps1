#requires -Version 7.4
$ErrorActionPreference = 'Stop'
if ((kubectl config current-context) -ne 'default') { throw 'Confirme o contexto do K3s do homelab.' }
$deployment = kubectl -n tomo get deployment tomo-web -o jsonpath='{.spec.template.spec.containers[0].image}'
if ($deployment -notlike 'ghcr.io/lucascamy/tomo:*') { throw 'Deployment do Tomo não identificado.' }
$client = '1045221470283-usbkpu3glejhpbtc90m6862d59o80pj0.apps.googleusercontent.com'
Write-Host "Cliente Web do Drive: $client"
$secret = Read-Host 'Cole somente o segredo do cliente Web do Drive (entrada oculta)' -AsSecureString
try {
  $value = [Net.NetworkCredential]::new('', $secret).Password.Trim()
  if ($value -notmatch '^[a-zA-Z0-9_-]{16,256}$') { throw 'Formato inválido. Informe somente o segredo.' }
  $secretObject = @{
    apiVersion = 'v1'; kind = 'Secret'; metadata = @{ name = 'tomo-drive-web'; namespace = 'tomo' }
    stringData = @{
      CLIENT_ID = $client
      CLIENT_SECRET = $value
      COOKIE_KEY = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    }
  }
  # create evita sobrescrever uma chave que protege sessões ativas.
  $secretObject | ConvertTo-Json -Depth 5 -Compress | kubectl -n tomo create -f - 2>$null
  if ($LASTEXITCODE) { throw 'Não foi possível criar o Secret. Confira o acesso e se ele já existe.' }
} finally {
  $secret.Dispose()
  $secretObject = $null
  $value = $null
}
Write-Host 'Configurado. Aguarde a atualização do volume no pod do Tomo.'
