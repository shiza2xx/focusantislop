!include LogicLib.nsh
!include nsDialogs.nsh

Var AntislopAutostartCheckbox
Var AntislopAutostartState

Function AntislopAutostartPage
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 20u "Optional startup"
  Pop $1
  ${NSD_CreateCheckbox} 0 28u 100% 12u "Start Antislop with Windows"
  Pop $AntislopAutostartCheckbox
  ${NSD_SetState} $AntislopAutostartCheckbox ${BST_UNCHECKED}

  nsDialogs::Show
FunctionEnd

Function AntislopAutostartPageLeave
  ${NSD_GetState} $AntislopAutostartCheckbox $AntislopAutostartState
FunctionEnd

Page custom AntislopAutostartPage AntislopAutostartPageLeave

!macro NSIS_HOOK_POSTINSTALL
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/ANTISLOP_AUTOSTART=" $R1
  ${If} $AntislopAutostartState == ${BST_CHECKED}
  ${OrIf} $R1 == "1"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Antislop" "$\"$INSTDIR\Antislop.exe$\""
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Antislop"
!macroend
