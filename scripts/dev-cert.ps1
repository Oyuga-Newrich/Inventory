param(
  [Parameter(Mandatory = $true)][string]$Dir,
  [Parameter(Mandatory = $true)][string]$San
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $Dir | Out-Null

Get-ChildItem Cert:\CurrentUser\My, Cert:\CurrentUser\Root |
  Where-Object { $_.FriendlyName -eq "Kodi Stock dev" } |
  Remove-Item -Force

$cert = New-SelfSignedCertificate `
  -Subject "CN=Kodi Stock dev" `
  -FriendlyName "Kodi Stock dev" `
  -KeyAlgorithm RSA `
  -KeyLength 2048 `
  -HashAlgorithm SHA256 `
  -KeyExportPolicy Exportable `
  -NotAfter (Get-Date).AddYears(1) `
  -CertStoreLocation "Cert:\CurrentUser\My" `
  -TextExtension @(
    "2.5.29.37={text}1.3.6.1.5.5.7.3.1",
    "2.5.29.17={text}$San"
  )

$rsa = [System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($cert)
if (-not $rsa) {
  throw "Could not read the development certificate key."
}

function ConvertTo-Pem([byte[]]$Bytes, [string]$Label) {
  $b64 = [Convert]::ToBase64String($Bytes, "InsertLineBreaks")
  "-----BEGIN $Label-----`r`n$b64`r`n-----END $Label-----`r`n"
}

$keyBytes = $rsa.Key.Export([System.Security.Cryptography.CngKeyBlobFormat]::Pkcs8PrivateBlob)
[System.IO.File]::WriteAllText((Join-Path $Dir "dev-key.pem"), (ConvertTo-Pem $keyBytes "PRIVATE KEY"))
[System.IO.File]::WriteAllText((Join-Path $Dir "dev-cert.pem"), (ConvertTo-Pem $cert.RawData "CERTIFICATE"))

$cer = Join-Path $Dir "dev-cert.cer"
[System.IO.File]::WriteAllBytes($cer, $cert.RawData)
& certutil -addstore -user Root $cer | Out-Null
Remove-Item $cer -Force
if ($LASTEXITCODE -ne 0) {
  throw "Could not trust the development certificate on this computer."
}
