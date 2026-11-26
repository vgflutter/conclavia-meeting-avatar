import type {TgSource} from '../types';
export type RelationKind='same-event'|'same-development'|'new-development'|'thematically-related'|'uncertain';
export interface ShadowArticle {ref:string;sourceId:string;sha256:string;current:boolean;previouslySeen:boolean;source:TgSource}
export interface ShadowRelation {left:string;right:string;kind:RelationKind;rule:string;identityKeys:string[];conflict?:boolean;newer?:string}
export interface ShadowDevelopment {id:string;articleRefs:string[];previouslyKnown:boolean}
export interface ShadowEvent {id:string;identityKey:string;articleRefs:string[];developments:ShadowDevelopment[];declaredOrigins:string[];importance:null}
export interface ShadowIndex {version:1;algorithm:'conservative-identities-v1';catalogSha256:string;articles:ShadowArticle[];events:ShadowEvent[];relations:ShadowRelation[]}
