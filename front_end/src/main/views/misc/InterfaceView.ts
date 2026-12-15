import { PanelName } from "../../dashboard/panels/common/PanelConstants.ts";
export interface InterfaceView{
    msg: string;
    //the message displaed in interface. 
    connected: boolean;
    //the indicators showing whether backend cponnected or not. 

    currentPanel: PanelName;
    //the current panel opened to the right of UI. 
}