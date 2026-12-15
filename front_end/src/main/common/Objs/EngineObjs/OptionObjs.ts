

export type OptionName = string;
export type BaseOptionValue = string;
export type PresetOptionValue = string[];
export const NO_OPTION = undefined;
export type PresetLabel =  string;

export type OptionValue = BaseOptionValue | typeof NO_OPTION;
export type UciOptionType = 'check' | 'spin' | 'combo' | 'button' | 'string';

/** EngineProperty.toJson(): every value is the *text* form, never a number or boolean. */
export interface EngineOptionBase {
    name: OptionName;
    type: UciOptionType;
    default_value: string | null;   
    // null if the engine declared no default
    value: string | null;           
    // same as current_value
    current_value: string | null;   // last text sent to the engine, else the default
}

    /** CompositeEngineProperty.toJson(engine) */
export interface SupportedPreset {
    label: PresetLabel;                  // e.g. "ELO"
    supported: true;
    properties: EngineOptionBase[];   // same order as the preset's option names
}

export interface UnsupportedPreset {
    label: PresetLabel;
    supported: false;               // no `properties` key at all
}

export type PresetOption = SupportedPreset | UnsupportedPreset;

export const isSupportedPreset = 
    (p:PresetOption): p is SupportedPreset => p.supported;

export interface EngineOptions {
    presetOptions: PresetOption[],
    advancedOptions: EngineOptionBase[]
}

export interface PendingChange { optionName: OptionName; value: OptionValue; }
