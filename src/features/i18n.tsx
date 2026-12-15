import {createContext,useContext,useEffect,useState} from 'react';
import type {ReactNode} from 'react';
import {parseUiLanguage,uiText} from '../core/ui-language';
import type {UiLanguage} from '../core/ui-language';
const key='cvstudio.interface.language';
const Context=createContext<{lang:UiLanguage;setLang:(lang:UiLanguage)=>void;t:(text:string)=>string}>({lang:'es',setLang:()=>{},t:text=>text});
export const useUi=()=>useContext(Context);
export function UiProvider({children}:{children:ReactNode}){const [lang,setLang]=useState<UiLanguage>(()=>parseUiLanguage(localStorage.getItem(key)));useEffect(()=>{document.documentElement.lang=lang;localStorage.setItem(key,lang);},[lang]);return <Context.Provider value={{lang,setLang,t:text=>uiText(lang,text)}}>{children}</Context.Provider>;}
