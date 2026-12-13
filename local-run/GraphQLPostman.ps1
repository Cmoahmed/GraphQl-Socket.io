param([ValidateSet('Preview','Import','Choose','Files','Confirm','Sidebar','OpenCollection','ViewRequest','SelectEnv','Runner','Results','Example')][string]$Action='Preview',[int]$X=0,[int]$Y=0)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$ae=[Windows.Automation.AutomationElement]
$tree=[Windows.Automation.TreeScope]
$condition=[Windows.Automation.Condition]::TrueCondition
$pmIDs=(Get-Process Postman).Id
$wins=$ae::RootElement.FindAll($tree::Children,$condition) | Where-Object {$pmIDs -contains $_.Current.ProcessId}
$pm=$wins | Where-Object { $_.Current.ProcessId -eq 12364 -and $_.Current.ClassName -eq 'Chrome_WidgetWin_1' } | Select-Object -First 1
if (!$pm -or ($pm.Current.Name -notlike "*MOHAMED Elshamy's Workspace*" -and $pm.Current.Name -ne "Import")) {throw 'Postman workspace not located'}
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class PMDesktop {
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr win,IntPtr hdc,uint flags);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr win);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr win,int cmd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr win);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags,uint x,uint y,uint data,UIntPtr extra);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(System.Drawing.Point point);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr hWnd, uint flags);
}
'@ -ReferencedAssemblies System.Drawing
[void][PMDesktop]::SetProcessDPIAware()
$hwnd=[IntPtr]$pm.Current.NativeWindowHandle
function Set-PostmanFocus {
  if ([PMDesktop]::IsIconic($hwnd)) { [void][PMDesktop]::ShowWindow($hwnd,9) }
  if ([PMDesktop]::GetForegroundWindow() -ne $hwnd) { [void][PMDesktop]::SetForegroundWindow($hwnd);Start-Sleep -Milliseconds 450 }
  if ([PMDesktop]::GetForegroundWindow() -ne $hwnd) {throw 'Postman is not focused'}
}
function Invoke-PostmanButton([int]$Left,[int]$Top) {
  Set-PostmanFocus
  $rect=$pm.Current.BoundingRectangle
  $point=New-Object System.Drawing.Point ([int]($rect.Left+$Left)),([int]($rect.Top+$Top))
  if ([PMDesktop]::GetAncestor([PMDesktop]::WindowFromPoint($point),2) -ne $hwnd) {throw 'Point outside Postman'}
  [void][PMDesktop]::SetCursorPos($point.X,$point.Y)
  [PMDesktop]::mouse_event(2,0,0,0,[UIntPtr]::Zero)
  [PMDesktop]::mouse_event(4,0,0,0,[UIntPtr]::Zero)
  Start-Sleep -Milliseconds 850
}
function Save-PostmanPreview {
  $r=$pm.Current.BoundingRectangle
  $bitmap=New-Object System.Drawing.Bitmap ([int]$r.Width),([int]$r.Height)
  $gfx=[Drawing.Graphics]::FromImage($bitmap)
  $handle=$gfx.GetHdc()
  try { if(![PMDesktop]::PrintWindow($hwnd,$handle,2)){throw 'Postman preview not available'} }
  finally { $gfx.ReleaseHdc($handle);$gfx.Dispose() }
  if($Action -in 'Runner','Example'){
    $region=New-Object Drawing.Rectangle 490,80,1095,930
  } elseif ($Action -eq 'Results') {
    $region=New-Object Drawing.Rectangle 490,80,1095,300
  } elseif($Action -eq 'Sidebar'){
    $region=New-Object Drawing.Rectangle 505,80,([int]$bitmap.Width-520),159
  } elseif($Action -in 'Preview','OpenCollection','ViewRequest') {
    $region=New-Object Drawing.Rectangle 0,0,([Math]::Min(570,$bitmap.Width)),([Math]::Min(880,$bitmap.Height))
  } else {
    $region=New-Object Drawing.Rectangle ([int][Math]::Max(0,($bitmap.Width-980)/2)),([int][Math]::Max(0,($bitmap.Height-720)/2)),([Math]::Min(980,$bitmap.Width)),([Math]::Min(720,$bitmap.Height))
  }
  $crop=$bitmap.Clone($region,$bitmap.PixelFormat)
  $crop.Save("$PSScriptRoot\PostmanGraphQL-view.png",[Drawing.Imaging.ImageFormat]::Png)
  $crop.Dispose()
  $bitmap.Dispose()
  $r.ToString()
  $region.ToString()
}
if($Action -eq 'Import') {
  Set-PostmanFocus
  [Windows.Forms.SendKeys]::SendWait('^o')
  Start-Sleep -Milliseconds 900
}
if($Action -in 'Choose','Confirm','OpenCollection','ViewRequest','SelectEnv') {
  Invoke-PostmanButton $X $Y
}
if ($Action -eq 'Files') {
  $file=(Resolve-Path -LiteralPath "$PSScriptRoot\..\postman\GraphQL-Assignment.postman_collection.json").Path
  $collection=Get-Content -Raw -Encoding UTF8 -LiteralPath $file | ConvertFrom-Json
  if($collection.info.name -ne 'Social App - GraphQL Assignment' -or $collection.item.Count -ne 9){throw 'Incorrect file'}
  $win=$ae::FromHandle([PMDesktop]::GetForegroundWindow())
  if ($pmIDs -notcontains $win.Current.ProcessId) {
    $fileDialog=$wins | Where-Object { $_.Current.ClassName -eq '#32770' -and $_.Current.Name -like 'Open*' } | Select-Object -First 1
    if ($fileDialog) {
      [void][PMDesktop]::SetForegroundWindow($fileDialog.Current.NativeWindowHandle)
      Start-Sleep -Milliseconds 200
      $win=$ae::FromHandle([PMDesktop]::GetForegroundWindow())
    }
  }
  $wins | ForEach-Object { $_.Current.ClassName+' '+$_.Current.Name }
  if ($pmIDs -notcontains $win.Current.ProcessId -or $win.Current.ClassName -ne '#32770' -or $win.Current.Name -notlike 'Open*'){throw "No Postman Open dialog"}
  [Windows.Forms.SendKeys]::SendWait('%n')
  Start-Sleep -Milliseconds 200
  if([PMDesktop]::GetForegroundWindow() -ne $win.Current.NativeWindowHandle){throw 'Open dialog changed'}
  [Windows.Forms.SendKeys]::SendWait('^a' + $file)
  Start-Sleep -Milliseconds 200
  if([PMDesktop]::GetForegroundWindow() -ne $win.Current.NativeWindowHandle){throw 'Open dialog changed'}
  [Windows.Forms.SendKeys]::SendWait('{ENTER}')
  Start-Sleep -Milliseconds 1500
}
Save-PostmanPreview
