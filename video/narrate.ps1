$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$videoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$audioPath = Join-Path $videoRoot 'audio'
New-Item -ItemType Directory -Force -Path $audioPath | Out-Null
$scenes = Get-Content -LiteralPath (Join-Path $videoRoot 'scenes.json') -Raw | ConvertFrom-Json
$speaker = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$voices = @($speaker.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name })
$chosenVoice = $voices | Where-Object { $_ -like '*Zira*' } | Select-Object -First 1
if ($chosenVoice) { $speaker.SelectVoice($chosenVoice) }
$speaker.Rate = -1
$speaker.Volume = 100
$format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(48000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
for ($index = 0; $index -lt $scenes.Count; $index++) {
    $target = Join-Path $audioPath ('voice-{0:D2}.wav' -f $index)
    $speaker.SetOutputToWaveFile($target, $format)
    $speaker.Speak($scenes[$index].voice)
    $speaker.SetOutputToNull()
    Write-Output ('Narrated scene {0:D2}: {1}' -f $index, $scenes[$index].chapter)
}
Write-Output ('Voice: ' + $speaker.Voice.Name)
$speaker.Dispose()
