/**
 * @license
 * Copyright 2019 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */
const t$1=globalThis,e$2=t$1.ShadowRoot&&(void 0===t$1.ShadyCSS||t$1.ShadyCSS.nativeShadow)&&"adoptedStyleSheets"in Document.prototype&&"replace"in CSSStyleSheet.prototype,s$2=Symbol(),o$3=new WeakMap;let n$2 = class n{constructor(t,e,o){if(this._$cssResult$=true,o!==s$2)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=t,this.t=e;}get styleSheet(){let t=this.o;const s=this.t;if(e$2&&void 0===t){const e=void 0!==s&&1===s.length;e&&(t=o$3.get(s)),void 0===t&&((this.o=t=new CSSStyleSheet).replaceSync(this.cssText),e&&o$3.set(s,t));}return t}toString(){return this.cssText}};const r$2=t=>new n$2("string"==typeof t?t:t+"",void 0,s$2),i$3=(t,...e)=>{const o=1===t.length?t[0]:e.reduce((e,s,o)=>e+(t=>{if(true===t._$cssResult$)return t.cssText;if("number"==typeof t)return t;throw Error("Value passed to 'css' function must be a 'css' function result: "+t+". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.")})(s)+t[o+1],t[0]);return new n$2(o,t,s$2)},S$1=(s,o)=>{if(e$2)s.adoptedStyleSheets=o.map(t=>t instanceof CSSStyleSheet?t:t.styleSheet);else for(const e of o){const o=document.createElement("style"),n=t$1.litNonce;void 0!==n&&o.setAttribute("nonce",n),o.textContent=e.cssText,s.appendChild(o);}},c$2=e$2?t=>t:t=>t instanceof CSSStyleSheet?(t=>{let e="";for(const s of t.cssRules)e+=s.cssText;return r$2(e)})(t):t;

/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const{is:i$2,defineProperty:e$1,getOwnPropertyDescriptor:h$1,getOwnPropertyNames:r$1,getOwnPropertySymbols:o$2,getPrototypeOf:n$1}=Object,a$1=globalThis,c$1=a$1.trustedTypes,l$1=c$1?c$1.emptyScript:"",p$1=a$1.reactiveElementPolyfillSupport,d$1=(t,s)=>t,u$1={toAttribute(t,s){switch(s){case Boolean:t=t?l$1:null;break;case Object:case Array:t=null==t?t:JSON.stringify(t);}return t},fromAttribute(t,s){let i=t;switch(s){case Boolean:i=null!==t;break;case Number:i=null===t?null:Number(t);break;case Object:case Array:try{i=JSON.parse(t);}catch(t){i=null;}}return i}},f$1=(t,s)=>!i$2(t,s),b$1={attribute:true,type:String,converter:u$1,reflect:false,useDefault:false,hasChanged:f$1};Symbol.metadata??=Symbol("metadata"),a$1.litPropertyMetadata??=new WeakMap;let y$1 = class y extends HTMLElement{static addInitializer(t){this._$Ei(),(this.l??=[]).push(t);}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(t,s=b$1){if(s.state&&(s.attribute=false),this._$Ei(),this.prototype.hasOwnProperty(t)&&((s=Object.create(s)).wrapped=true),this.elementProperties.set(t,s),!s.noAccessor){const i=Symbol(),h=this.getPropertyDescriptor(t,i,s);void 0!==h&&e$1(this.prototype,t,h);}}static getPropertyDescriptor(t,s,i){const{get:e,set:r}=h$1(this.prototype,t)??{get(){return this[s]},set(t){this[s]=t;}};return {get:e,set(s){const h=e?.call(this);r?.call(this,s),this.requestUpdate(t,h,i);},configurable:true,enumerable:true}}static getPropertyOptions(t){return this.elementProperties.get(t)??b$1}static _$Ei(){if(this.hasOwnProperty(d$1("elementProperties")))return;const t=n$1(this);t.finalize(),void 0!==t.l&&(this.l=[...t.l]),this.elementProperties=new Map(t.elementProperties);}static finalize(){if(this.hasOwnProperty(d$1("finalized")))return;if(this.finalized=true,this._$Ei(),this.hasOwnProperty(d$1("properties"))){const t=this.properties,s=[...r$1(t),...o$2(t)];for(const i of s)this.createProperty(i,t[i]);}const t=this[Symbol.metadata];if(null!==t){const s=litPropertyMetadata.get(t);if(void 0!==s)for(const[t,i]of s)this.elementProperties.set(t,i);}this._$Eh=new Map;for(const[t,s]of this.elementProperties){const i=this._$Eu(t,s);void 0!==i&&this._$Eh.set(i,t);}this.elementStyles=this.finalizeStyles(this.styles);}static finalizeStyles(s){const i=[];if(Array.isArray(s)){const e=new Set(s.flat(1/0).reverse());for(const s of e)i.unshift(c$2(s));}else void 0!==s&&i.push(c$2(s));return i}static _$Eu(t,s){const i=s.attribute;return  false===i?void 0:"string"==typeof i?i:"string"==typeof t?t.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=false,this.hasUpdated=false,this._$Em=null,this._$Ev();}_$Ev(){this._$ES=new Promise(t=>this.enableUpdating=t),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(t=>t(this));}addController(t){(this._$EO??=new Set).add(t),void 0!==this.renderRoot&&this.isConnected&&t.hostConnected?.();}removeController(t){this._$EO?.delete(t);}_$E_(){const t=new Map,s=this.constructor.elementProperties;for(const i of s.keys())this.hasOwnProperty(i)&&(t.set(i,this[i]),delete this[i]);t.size>0&&(this._$Ep=t);}createRenderRoot(){const t=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return S$1(t,this.constructor.elementStyles),t}connectedCallback(){this.renderRoot??=this.createRenderRoot(),this.enableUpdating(true),this._$EO?.forEach(t=>t.hostConnected?.());}enableUpdating(t){}disconnectedCallback(){this._$EO?.forEach(t=>t.hostDisconnected?.());}attributeChangedCallback(t,s,i){this._$AK(t,i);}_$ET(t,s){const i=this.constructor.elementProperties.get(t),e=this.constructor._$Eu(t,i);if(void 0!==e&&true===i.reflect){const h=(void 0!==i.converter?.toAttribute?i.converter:u$1).toAttribute(s,i.type);this._$Em=t,null==h?this.removeAttribute(e):this.setAttribute(e,h),this._$Em=null;}}_$AK(t,s){const i=this.constructor,e=i._$Eh.get(t);if(void 0!==e&&this._$Em!==e){const t=i.getPropertyOptions(e),h="function"==typeof t.converter?{fromAttribute:t.converter}:void 0!==t.converter?.fromAttribute?t.converter:u$1;this._$Em=e;const r=h.fromAttribute(s,t.type);this[e]=r??this._$Ej?.get(e)??r,this._$Em=null;}}requestUpdate(t,s,i,e=false,h){if(void 0!==t){const r=this.constructor;if(false===e&&(h=this[t]),i??=r.getPropertyOptions(t),!((i.hasChanged??f$1)(h,s)||i.useDefault&&i.reflect&&h===this._$Ej?.get(t)&&!this.hasAttribute(r._$Eu(t,i))))return;this.C(t,s,i);} false===this.isUpdatePending&&(this._$ES=this._$EP());}C(t,s,{useDefault:i,reflect:e,wrapped:h},r){i&&!(this._$Ej??=new Map).has(t)&&(this._$Ej.set(t,r??s??this[t]),true!==h||void 0!==r)||(this._$AL.has(t)||(this.hasUpdated||i||(s=void 0),this._$AL.set(t,s)),true===e&&this._$Em!==t&&(this._$Eq??=new Set).add(t));}async _$EP(){this.isUpdatePending=true;try{await this._$ES;}catch(t){Promise.reject(t);}const t=this.scheduleUpdate();return null!=t&&await t,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??=this.createRenderRoot(),this._$Ep){for(const[t,s]of this._$Ep)this[t]=s;this._$Ep=void 0;}const t=this.constructor.elementProperties;if(t.size>0)for(const[s,i]of t){const{wrapped:t}=i,e=this[s];true!==t||this._$AL.has(s)||void 0===e||this.C(s,void 0,i,e);}}let t=false;const s=this._$AL;try{t=this.shouldUpdate(s),t?(this.willUpdate(s),this._$EO?.forEach(t=>t.hostUpdate?.()),this.update(s)):this._$EM();}catch(s){throw t=false,this._$EM(),s}t&&this._$AE(s);}willUpdate(t){}_$AE(t){this._$EO?.forEach(t=>t.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=true,this.firstUpdated(t)),this.updated(t);}_$EM(){this._$AL=new Map,this.isUpdatePending=false;}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(t){return  true}update(t){this._$Eq&&=this._$Eq.forEach(t=>this._$ET(t,this[t])),this._$EM();}updated(t){}firstUpdated(t){}};y$1.elementStyles=[],y$1.shadowRootOptions={mode:"open"},y$1[d$1("elementProperties")]=new Map,y$1[d$1("finalized")]=new Map,p$1?.({ReactiveElement:y$1}),(a$1.reactiveElementVersions??=[]).push("2.1.2");

/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */
const t=globalThis,i$1=t=>t,s$1=t.trustedTypes,e=s$1?s$1.createPolicy("lit-html",{createHTML:t=>t}):void 0,h="$lit$",o$1=`lit$${Math.random().toFixed(9).slice(2)}$`,n="?"+o$1,r=`<${n}>`,l=document,c=()=>l.createComment(""),a=t=>null===t||"object"!=typeof t&&"function"!=typeof t,u=Array.isArray,d=t=>u(t)||"function"==typeof t?.[Symbol.iterator],f="[ \t\n\f\r]",v=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,_=/-->/g,m=/>/g,p=RegExp(`>|${f}(?:([^\\s"'>=/]+)(${f}*=${f}*(?:[^ \t\n\f\r"'\`<>=]|("|')|))|$)`,"g"),g=/'/g,$=/"/g,y=/^(?:script|style|textarea|title)$/i,x=t=>(i,...s)=>({_$litType$:t,strings:i,values:s}),b=x(1),w=x(2),E=Symbol.for("lit-noChange"),A=Symbol.for("lit-nothing"),C=new WeakMap,P=l.createTreeWalker(l,129);function V(t,i){if(!u(t)||!t.hasOwnProperty("raw"))throw Error("invalid template strings array");return void 0!==e?e.createHTML(i):i}const N=(t,i)=>{const s=t.length-1,e=[];let n,l=2===i?"<svg>":3===i?"<math>":"",c=v;for(let i=0;i<s;i++){const s=t[i];let a,u,d=-1,f=0;for(;f<s.length&&(c.lastIndex=f,u=c.exec(s),null!==u);)f=c.lastIndex,c===v?"!--"===u[1]?c=_:void 0!==u[1]?c=m:void 0!==u[2]?(y.test(u[2])&&(n=RegExp("</"+u[2],"g")),c=p):void 0!==u[3]&&(c=p):c===p?">"===u[0]?(c=n??v,d=-1):void 0===u[1]?d=-2:(d=c.lastIndex-u[2].length,a=u[1],c=void 0===u[3]?p:'"'===u[3]?$:g):c===$||c===g?c=p:c===_||c===m?c=v:(c=p,n=void 0);const x=c===p&&t[i+1].startsWith("/>")?" ":"";l+=c===v?s+r:d>=0?(e.push(a),s.slice(0,d)+h+s.slice(d)+o$1+x):s+o$1+(-2===d?i:x);}return [V(t,l+(t[s]||"<?>")+(2===i?"</svg>":3===i?"</math>":"")),e]};class S{constructor({strings:t,_$litType$:i},e){let r;this.parts=[];let l=0,a=0;const u=t.length-1,d=this.parts,[f,v]=N(t,i);if(this.el=S.createElement(f,e),P.currentNode=this.el.content,2===i||3===i){const t=this.el.content.firstChild;t.replaceWith(...t.childNodes);}for(;null!==(r=P.nextNode())&&d.length<u;){if(1===r.nodeType){if(r.hasAttributes())for(const t of r.getAttributeNames())if(t.endsWith(h)){const i=v[a++],s=r.getAttribute(t).split(o$1),e=/([.?@])?(.*)/.exec(i);d.push({type:1,index:l,name:e[2],strings:s,ctor:"."===e[1]?I:"?"===e[1]?L:"@"===e[1]?z:H$2}),r.removeAttribute(t);}else t.startsWith(o$1)&&(d.push({type:6,index:l}),r.removeAttribute(t));if(y.test(r.tagName)){const t=r.textContent.split(o$1),i=t.length-1;if(i>0){r.textContent=s$1?s$1.emptyScript:"";for(let s=0;s<i;s++)r.append(t[s],c()),P.nextNode(),d.push({type:2,index:++l});r.append(t[i],c());}}}else if(8===r.nodeType)if(r.data===n)d.push({type:2,index:l});else {let t=-1;for(;-1!==(t=r.data.indexOf(o$1,t+1));)d.push({type:7,index:l}),t+=o$1.length-1;}l++;}}static createElement(t,i){const s=l.createElement("template");return s.innerHTML=t,s}}function M(t,i,s=t,e){if(i===E)return i;let h=void 0!==e?s._$Co?.[e]:s._$Cl;const o=a(i)?void 0:i._$litDirective$;return h?.constructor!==o&&(h?._$AO?.(false),void 0===o?h=void 0:(h=new o(t),h._$AT(t,s,e)),void 0!==e?(s._$Co??=[])[e]=h:s._$Cl=h),void 0!==h&&(i=M(t,h._$AS(t,i.values),h,e)),i}class R{constructor(t,i){this._$AV=[],this._$AN=void 0,this._$AD=t,this._$AM=i;}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(t){const{el:{content:i},parts:s}=this._$AD,e=(t?.creationScope??l).importNode(i,true);P.currentNode=e;let h=P.nextNode(),o=0,n=0,r=s[0];for(;void 0!==r;){if(o===r.index){let i;2===r.type?i=new k(h,h.nextSibling,this,t):1===r.type?i=new r.ctor(h,r.name,r.strings,this,t):6===r.type&&(i=new Z(h,this,t)),this._$AV.push(i),r=s[++n];}o!==r?.index&&(h=P.nextNode(),o++);}return P.currentNode=l,e}p(t){let i=0;for(const s of this._$AV) void 0!==s&&(void 0!==s.strings?(s._$AI(t,s,i),i+=s.strings.length-2):s._$AI(t[i])),i++;}}class k{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(t,i,s,e){this.type=2,this._$AH=A,this._$AN=void 0,this._$AA=t,this._$AB=i,this._$AM=s,this.options=e,this._$Cv=e?.isConnected??true;}get parentNode(){let t=this._$AA.parentNode;const i=this._$AM;return void 0!==i&&11===t?.nodeType&&(t=i.parentNode),t}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(t,i=this){t=M(this,t,i),a(t)?t===A||null==t||""===t?(this._$AH!==A&&this._$AR(),this._$AH=A):t!==this._$AH&&t!==E&&this._(t):void 0!==t._$litType$?this.$(t):void 0!==t.nodeType?this.T(t):d(t)?this.k(t):this._(t);}O(t){return this._$AA.parentNode.insertBefore(t,this._$AB)}T(t){this._$AH!==t&&(this._$AR(),this._$AH=this.O(t));}_(t){this._$AH!==A&&a(this._$AH)?this._$AA.nextSibling.data=t:this.T(l.createTextNode(t)),this._$AH=t;}$(t){const{values:i,_$litType$:s}=t,e="number"==typeof s?this._$AC(t):(void 0===s.el&&(s.el=S.createElement(V(s.h,s.h[0]),this.options)),s);if(this._$AH?._$AD===e)this._$AH.p(i);else {const t=new R(e,this),s=t.u(this.options);t.p(i),this.T(s),this._$AH=t;}}_$AC(t){let i=C.get(t.strings);return void 0===i&&C.set(t.strings,i=new S(t)),i}k(t){u(this._$AH)||(this._$AH=[],this._$AR());const i=this._$AH;let s,e=0;for(const h of t)e===i.length?i.push(s=new k(this.O(c()),this.O(c()),this,this.options)):s=i[e],s._$AI(h),e++;e<i.length&&(this._$AR(s&&s._$AB.nextSibling,e),i.length=e);}_$AR(t=this._$AA.nextSibling,s){for(this._$AP?.(false,true,s);t!==this._$AB;){const s=i$1(t).nextSibling;i$1(t).remove(),t=s;}}setConnected(t){ void 0===this._$AM&&(this._$Cv=t,this._$AP?.(t));}}let H$2 = class H{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(t,i,s,e,h){this.type=1,this._$AH=A,this._$AN=void 0,this.element=t,this.name=i,this._$AM=e,this.options=h,s.length>2||""!==s[0]||""!==s[1]?(this._$AH=Array(s.length-1).fill(new String),this.strings=s):this._$AH=A;}_$AI(t,i=this,s,e){const h=this.strings;let o=false;if(void 0===h)t=M(this,t,i,0),o=!a(t)||t!==this._$AH&&t!==E,o&&(this._$AH=t);else {const e=t;let n,r;for(t=h[0],n=0;n<h.length-1;n++)r=M(this,e[s+n],i,n),r===E&&(r=this._$AH[n]),o||=!a(r)||r!==this._$AH[n],r===A?t=A:t!==A&&(t+=(r??"")+h[n+1]),this._$AH[n]=r;}o&&!e&&this.j(t);}j(t){t===A?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,t??"");}};class I extends H$2{constructor(){super(...arguments),this.type=3;}j(t){this.element[this.name]=t===A?void 0:t;}}class L extends H$2{constructor(){super(...arguments),this.type=4;}j(t){this.element.toggleAttribute(this.name,!!t&&t!==A);}}class z extends H$2{constructor(t,i,s,e,h){super(t,i,s,e,h),this.type=5;}_$AI(t,i=this){if((t=M(this,t,i,0)??A)===E)return;const s=this._$AH,e=t===A&&s!==A||t.capture!==s.capture||t.once!==s.once||t.passive!==s.passive,h=t!==A&&(s===A||e);e&&this.element.removeEventListener(this.name,this,s),h&&this.element.addEventListener(this.name,this,t),this._$AH=t;}handleEvent(t){"function"==typeof this._$AH?this._$AH.call(this.options?.host??this.element,t):this._$AH.handleEvent(t);}}class Z{constructor(t,i,s){this.element=t,this.type=6,this._$AN=void 0,this._$AM=i,this.options=s;}get _$AU(){return this._$AM._$AU}_$AI(t){M(this,t);}}const B=t.litHtmlPolyfillSupport;B?.(S,k),(t.litHtmlVersions??=[]).push("3.3.3");const D=(t,i,s)=>{const e=s?.renderBefore??i;let h=e._$litPart$;if(void 0===h){const t=s?.renderBefore??null;e._$litPart$=h=new k(i.insertBefore(c(),t),t,void 0,s??{});}return h._$AI(t),h};

/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */const s=globalThis;class i extends y$1{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0;}createRenderRoot(){const t=super.createRenderRoot();return this.renderOptions.renderBefore??=t.firstChild,t}update(t){const r=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(t),this._$Do=D(r,this.renderRoot,this.renderOptions);}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(true);}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(false);}render(){return E}}i._$litElement$=true,i["finalized"]=true,s.litElementHydrateSupport?.({LitElement:i});const o=s.litElementPolyfillSupport;o?.({LitElement:i});(s.litElementVersions??=[]).push("4.2.2");

// What tap, hold and double tap do on the card (`tap_action`, `hold_action`,
// `double_tap_action`): Home Assistant's standard actions, sent up through its
// card action event, or History, which the card handles itself.
/** The card's own action: opens the history popup. */
const HISTORY_ACTION = "history";
/** Home Assistant's action that does nothing. */
const NO_ACTION = "none";
const GESTURES = ["tap", "hold", "double_tap"];
const DEFAULT_ACTIONS = {
    tap: { action: HISTORY_ACTION },
    hold: { action: "more-info" },
    double_tap: { action: NO_ACTION },
};
const actionKey = (gesture) => `${gesture}_action`;
/** The action set for `gesture`, or its default. */
function actionFor(config, gesture) {
    return config[actionKey(gesture)] ?? DEFAULT_ACTIONS[gesture];
}
const HOLD_MS = 500;
const DOUBLE_TAP_MS = 250;
/** Tells tap, hold and double tap apart on the card's `ha-card`. Presses that
 * start on a button (the Gauge layout's controls) are the button's alone. A
 * tap waits for a possible second tap only while double tap does something. */
class GestureHandler {
    constructor(_run, _doubleTapEnabled) {
        this._run = _run;
        this._doubleTapEnabled = _doubleTapEnabled;
        this._held = false;
        this.pointerDown = (ev) => {
            if (ev.button !== 0 || fromButton(ev))
                return;
            this._held = false;
            window.clearTimeout(this._holdTimer);
            this._holdTimer = window.setTimeout(() => {
                this._held = true;
                this._run("hold");
            }, HOLD_MS);
        };
        this.pointerEnd = () => {
            window.clearTimeout(this._holdTimer);
        };
        this.click = (ev) => {
            if (fromButton(ev))
                return;
            if (this._held) {
                this._held = false;
                return;
            }
            if (!this._doubleTapEnabled()) {
                this._run("tap");
                return;
            }
            if (this._tapTimer !== undefined) {
                window.clearTimeout(this._tapTimer);
                this._tapTimer = undefined;
                this._run("double_tap");
                return;
            }
            this._tapTimer = window.setTimeout(() => {
                this._tapTimer = undefined;
                this._run("tap");
            }, DOUBLE_TAP_MS);
        };
        /** A long press shows no context menu once it has become a hold. */
        this.contextMenu = (ev) => {
            if (this._held)
                ev.preventDefault();
        };
        this.keyDown = (ev) => {
            if ((ev.key === "Enter" || ev.key === " ") && !fromButton(ev)) {
                ev.preventDefault();
                this._run("tap");
            }
        };
    }
    cancel() {
        window.clearTimeout(this._holdTimer);
        window.clearTimeout(this._tapTimer);
        this._tapTimer = undefined;
    }
}
function fromButton(ev) {
    return ev.composedPath().some((el) => el instanceof HTMLButtonElement);
}

// Reading a helper's status entity: finding it from the device, and what the
// card says about it. Shared by every layout.
const DOMAIN = "meihumiditycontrol";
const CARD_TYPE = "mei-humidity-control-card";
/** Status values that mean a run is going (the fan is being managed). */
const RUN_STATUSES = ["manual", "shower", "humid", "not_clearing"];
function isRunStatus(value) {
    return RUN_STATUSES.includes(value);
}
/** The card greys out when a run's status has not been updated for this long. */
const STALE_AFTER_MS = 10 * 60 * 1000;
const STATUS_LABELS = {
    idle: "Idle",
    manual: "Manual",
    shower: "Shower",
    humid: "Humid",
    not_clearing: "Not clearing",
    hands_off: "Hands off",
};
/** The entity of `device` with the given translation key (e.g. "status"). */
function findEntity(hass, deviceId, translationKey) {
    if (!deviceId)
        return undefined;
    return Object.values(hass.entities ?? {}).find((e) => e.device_id === deviceId &&
        e.platform === DOMAIN &&
        e.translation_key === translationKey)?.entity_id;
}
/** The first Humidity control helper's device, for the card picker's preview. */
function firstDevice(hass) {
    return Object.values(hass.entities ?? {}).find((e) => e.platform === DOMAIN && e.translation_key === "status" && e.device_id)?.device_id ?? undefined;
}
function time$1(value) {
    if (typeof value !== "string" && typeof value !== "number")
        return undefined;
    const t = typeof value === "number" ? value : Date.parse(value);
    return Number.isNaN(t) ? undefined : t;
}
function number$1(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
/** A text attribute of the Status sensor (e.g. an entity id), or undefined if
 * it is missing or empty. */
function attrString(view, name) {
    const v = view.attributes[name];
    return typeof v === "string" && v ? v : undefined;
}
/** A number attribute of the Status sensor, or undefined if it isn't one. */
function attrNumber(view, name) {
    return number$1(view.attributes[name]);
}
/** "7 min", "1 h 32 min". */
function minutes(ms) {
    const total = Math.max(0, Math.round(ms / 60000));
    if (total < 60)
        return `${total} min`;
    const h = Math.floor(total / 60);
    const m = total % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
}
function readStatus(state, now) {
    if (!state || state.state === "unavailable" || state.state === "unknown") {
        return {
            value: "unavailable",
            label: "Unavailable",
            running: false,
            greyed: true,
            referencePaused: false,
            referencePausedBy: [],
            attributes: {},
        };
    }
    const a = state.attributes;
    const value = state.state;
    const running = isRunStatus(value);
    const updatedAt = time$1(a.updated_at);
    const stale = running && updatedAt !== undefined && now - updatedAt > STALE_AFTER_MS;
    const humidityGone = a.humidity_available === false;
    let timeText;
    const endsBy = time$1(a.ends_by);
    const startedAt = time$1(a.started_at);
    if ((value === "manual" || value === "not_clearing") && endsBy !== undefined) {
        timeText = `off in ${minutes(endsBy - now)}`;
    }
    else if (running && startedAt !== undefined) {
        timeText = minutes(now - startedAt);
    }
    return {
        value,
        label: STATUS_LABELS[value] ?? value,
        running,
        greyed: stale || humidityGone,
        greyedBecause: humidityGone
            ? "humidity unavailable"
            : stale && updatedAt !== undefined
                ? `no data for ${minutes(now - updatedAt)}`
                : undefined,
        humidity: humidityGone ? undefined : number$1(a.humidity),
        referencePaused: a.reference_paused === true,
        referencePausedBy: Array.isArray(a.reference_paused_by)
            ? a.reference_paused_by.filter((n) => typeof n === "string")
            : [],
        fanOn: typeof a.fan_on === "boolean" ? a.fan_on : undefined,
        timeText,
        attributes: a,
    };
}
/** The one line the line layout shows, e.g. "Shower · 82% · 18 min". Greyed, it
 * says why instead of the figures. The reference-paused note comes before the
 * time, so a narrow card cuts the time rather than the note. */
function statusLine(view) {
    const parts = [view.label];
    if (view.greyedBecause) {
        parts.push(view.greyedBecause);
    }
    else if (view.humidity !== undefined) {
        parts.push(`${Math.round(view.humidity)}%`);
    }
    if (view.referencePaused)
        parts.push(PAUSED_NOTE);
    if (!view.greyed && view.timeText)
        parts.push(view.timeText);
    return parts.join(" · ");
}
const PAUSED_NOTE = "comparison paused";
/** "Reference paused by: Window fan, Bedroom door": the paused note's tooltip, while
 * the reference is paused by named entities. The note itself says only "comparison
 * paused", so a long list never crowds the card; the more-info dialog lists them too. */
function referencePausedByText(view) {
    if (!view.referencePaused || !view.referencePausedBy.length)
        return undefined;
    return `Reference paused by: ${view.referencePausedBy.join(", ")}`;
}

// The controls for the helper's current state (spec story 82): Stop and +15 min
// while running, Run (labelled with the manual run time) while idle, and Resume
// plus Turn off (if the fan is on) while hands off. Each presses one of the
// helper's own entities, found on its device by translation key.
/** The helper's Manual run time number entity, whose value labels the Run button. */
function manualRunTimeEntity(hass, deviceId) {
    return findEntity(hass, deviceId, "manual_run_time");
}
function manualRunTime(hass, deviceId) {
    const id = manualRunTimeEntity(hass, deviceId);
    const value = id ? Number(hass.states[id]?.state) : NaN;
    return Number.isFinite(value) ? value : undefined;
}
function controlsFor(view, hass, deviceId) {
    const entity = (key) => findEntity(hass, deviceId, key);
    const press = (key, label, title) => {
        const entityId = entity(key);
        return entityId ? [{ label, title, domain: "button", service: "press", entityId }] : [];
    };
    if (view.running) {
        return [
            ...press("stop", "Stop", "End the run and turn the fan off"),
            ...press("extend", "+15 min", "Keep the fan running 15 minutes longer"),
        ];
    }
    if (view.value === "idle") {
        const minutes = manualRunTime(hass, deviceId);
        return press("run", minutes === undefined ? "Run" : `Run ${minutes} min`, "Run the fan for the manual run time");
    }
    if (view.value === "hands_off") {
        const automatic = entity("automatic_control");
        return [
            ...(automatic
                ? [{
                        label: "Resume",
                        title: "Turn Automatic control back on",
                        domain: "switch",
                        service: "turn_on",
                        entityId: automatic,
                    }]
                : []),
            ...(view.fanOn ? press("stop", "Turn off", "Turn the fan off") : []),
        ];
    }
    return [];
}

// The line layout: a tile with the fan icon, the helper's name and one line
// saying what it is doing and why.
const fanIcon = (spinning, size) => b `
  <svg
    width=${size}
    height=${size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="var(--mhc-color)"
    stroke-width="2"
    stroke-linecap="round"
    aria-hidden="true"
  >
    ${w `<g class=${spinning ? "spin" : ""}>
      <circle cx="12" cy="12" r="2"></circle>
      <path d="M12 10c0-4 1-7 4-7s2 4-2 7"></path>
      <path d="M13.7 13c3.5 2 5.6 4.3 4.1 6.9s-4.5-.4-4.9-4.9"></path>
      <path d="M10.3 13c-3.5 2-6.5 2.7-8 .1s2.4-3.8 6.5-2"></path>
    </g>`}
  </svg>
`;
function renderLine(names, view) {
    const line = statusLine(view);
    // The tooltip adds what is pausing the reference, which the line leaves out.
    const pausedBy = referencePausedByText(view);
    const title = pausedBy ? `${line}\n${pausedBy}` : line;
    return b `
    <div class="line">
      <div class="icon">${fanIcon(view.running && !view.greyed, 24)}</div>
      <div class="text">
        <div class="name">${names.title}</div>
        <div class="status" title=${title}>${line}</div>
      </div>
    </div>
  `;
}
// One grid row is 56px, 54px inside the card's border: a 36px icon or the two
// text lines (20px + 16px), with 9px above and below (#29).
const lineStyles = i$3 `
  .line {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 9px 12px;
  }
  .icon {
    width: 36px;
    height: 36px;
    flex: none;
    border-radius: 50%;
    background: var(--mhc-soft);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    font-size: 14px;
    font-weight: 500;
    line-height: 20px;
    color: var(--primary-text-color);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .status {
    font-size: 12px;
    line-height: 16px;
    color: var(--secondary-text-color);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  :host([greyed]) .text {
    opacity: 0.6;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .spin {
    animation: spin 2.4s linear infinite;
    transform-origin: 12px 12px;
  }
  @media (prefers-reduced-motion: reduce) {
    .spin {
      animation: none;
    }
  }
`;

// The gauge layout: the bathroom's humidity on a bar against the reference and
// the level the room is clear at, with the controls for the current state at the bottom.
function num(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function at(value) {
    if (typeof value !== "string")
        return undefined;
    const t = Date.parse(value);
    return Number.isNaN(t) ? undefined : t;
}
/** "18m", "62m": minutes only, to keep the chip short. */
function short(ms) {
    return `${Math.max(0, Math.round(ms / 60000))}m`;
}
const pct = (v) => `${Math.round(v)}%`;
/** The chip: the status, with the time left in a manual run or the run's time so far.
 * Not clearing reads "Alert 62m" (the mockup's), short enough to leave the name room. */
function chip(view, now) {
    if (view.greyed || !view.running)
        return view.label;
    const a = view.attributes;
    const endsBy = at(a.ends_by);
    const startedAt = at(a.started_at);
    if (view.value === "manual" && endsBy !== undefined)
        return `${view.label} ${short(endsBy - now)}`;
    const label = view.value === "not_clearing" ? "Alert" : view.label;
    if (startedAt !== undefined)
        return `${label} ${short(now - startedAt)}`;
    return view.label;
}
function renderGauge(names, view, ctx) {
    const now = Date.now();
    const a = view.attributes;
    const humidity = view.humidity;
    const reference = num(a.reference_humidity);
    const stop = num(a.stop_target);
    const peak = num(a.peak_humidity);
    // Without a reference, the run's peak is the other landmark.
    const mark = reference ?? (view.running ? peak : undefined);
    const markLabel = reference !== undefined ? (names.reference ?? "Reference") : "Peak";
    // The legend's short label: the note already names the reference, and a long
    // name would wrap the legend past the card's rows.
    const markShort = reference !== undefined ? "Ref" : "Peak";
    // The bar's screen-reader label: the reference's name as the card resolved it
    // (a user's "Bed" stays "Bed"); the peak is a plain word mid-sentence.
    const markSpoken = reference !== undefined ? markLabel : "peak";
    const values = [humidity, mark, stop].filter((v) => v !== undefined);
    const lo = Math.max(0, Math.min(40, Math.floor(Math.min(...values, 100) - 5)));
    const hi = Math.min(100, Math.max(90, Math.ceil(Math.max(...values, 0) + 5)));
    const x = (v) => `${(Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * 100).toFixed(1)}%`;
    let note = "";
    // The paused note's tooltip says what is pausing the reference.
    let noteTitle;
    if (view.greyedBecause)
        note = view.greyedBecause;
    else if (view.referencePaused) {
        note = PAUSED_NOTE;
        noteTitle = referencePausedByText(view);
    }
    else if (humidity !== undefined && reference !== undefined) {
        const gap = Math.round(humidity - reference);
        note = `${gap >= 0 ? "+" : "−"}${Math.abs(gap)} vs ${markLabel}`;
    }
    else if (view.running && peak !== undefined)
        note = `peak ${pct(peak)}`;
    return b `
    <div class="gauge">
      <div class="head">
        <div class="who">
          ${fanIcon(view.running && !view.greyed, 20)}
          <span class="name">${names.title}</span>
        </div>
        <span class="chip">${chip(view, now)}</span>
      </div>
      <div class="body">
        <div class="reading">
          <span class="big">${humidity === undefined ? "—" : pct(humidity)}</span>
          <span class="note" title=${noteTitle ?? note}>${note}</span>
        </div>
        <div class="bar" role="img" aria-label=${barLabel(humidity, mark, markSpoken, stop)}>
          ${humidity === undefined ? A : b `<div class="fill" style="width:${x(humidity)}"></div>`}
          ${mark === undefined
        ? A
        : b `<div class="tick mark ${view.referencePaused ? "paused" : ""}" style="left:${x(mark)}"></div>`}
          ${stop === undefined ? A : b `<div class="tick stop" style="left:${x(stop)}"></div>`}
        </div>
        <div class="legend">
          <span>${mark === undefined ? "" : `${markShort} ${pct(mark)}`}</span>
          <span class="stop">${stop === undefined ? "" : `Clear at ${pct(stop)}`}</span>
        </div>
      </div>
      ${ctx.controls.length
        ? b `<div class="controls">
            ${ctx.controls.map((c) => b `<button
                type="button"
                title=${c.title}
                @click=${(e) => {
            e.stopPropagation();
            ctx.call(c);
        }}
              >
                ${c.label}
              </button>`)}
          </div>`
        : A}
    </div>
  `;
}
function barLabel(humidity, mark, markLabel, stop) {
    const parts = [humidity === undefined ? "Humidity unknown" : `Humidity ${pct(humidity)}`];
    if (mark !== undefined)
        parts.push(`${markLabel} ${pct(mark)}`);
    if (stop !== undefined)
        parts.push(`clear at ${pct(stop)}`);
    return parts.join(", ");
}
const gaugeStyles = i$3 `
  .gauge {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    box-sizing: border-box;
    height: 100%;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .who svg {
    flex: none;
  }
  .gauge .name {
    font-size: 14px;
    font-weight: 500;
    color: var(--primary-text-color);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .chip {
    flex: none;
    font-size: 12px;
    font-weight: 600;
    padding: 3px 8px;
    border-radius: 999px;
    background: var(--mhc-soft);
    color: var(--mhc-text);
    white-space: nowrap;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .reading {
    display: flex;
    /* Centred, not on the baseline: a 2-line note then fits beside the number
       instead of making the row taller. */
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .big {
    flex: none;
    font-size: 28px;
    line-height: 32px;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--primary-text-color);
  }
  .note {
    min-width: 0;
    font-size: 12px;
    line-height: 16px;
    color: var(--secondary-text-color);
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .bar {
    position: relative;
    height: 8px;
    border-radius: 4px;
    margin-top: 4px;
    background: color-mix(in srgb, var(--primary-text-color) 12%, transparent);
  }
  .fill {
    position: absolute;
    inset: 0 auto 0 0;
    border-radius: 4px;
    background: var(--mhc-color);
  }
  .tick {
    position: absolute;
    top: -4px;
    bottom: -4px;
    width: 2px;
    margin-left: -1px;
    border-radius: 1px;
  }
  .tick.mark {
    background: var(--primary-text-color);
  }
  .tick.mark.paused {
    opacity: 0.35;
  }
  .tick.stop {
    background: var(--success-color, #43a047);
  }
  .legend {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-size: 11px;
    line-height: 14px;
    color: var(--secondary-text-color);
    white-space: nowrap;
  }
  .legend span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .legend .stop {
    color: var(--success-color, #43a047);
  }
  :host([greyed]) .body,
  :host([greyed]) .who .name {
    opacity: 0.6;
  }
  .controls {
    display: flex;
    gap: 8px;
    margin-top: auto;
  }
  .controls button {
    flex: 1;
    min-width: 0;
    height: 36px;
    border-radius: 10px;
    border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.3));
    background: var(--secondary-background-color, transparent);
    color: var(--primary-text-color);
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .controls button:hover {
    background: color-mix(in srgb, var(--mhc-color) 15%, var(--secondary-background-color, transparent));
  }
  .controls button:focus-visible {
    outline: 2px solid var(--mhc-color);
    outline-offset: 1px;
  }
`;

// The humidity chart's drawing, for any time window: the bathroom humidity and
// reference series (history read once, then live readings), their lines (broken
// where a reading was unavailable, the last reading carried on to the window's
// end), the stop line, the paused-reference style and the humidity scale. The
// Graph layout draws its last hour with it; callers add their own run shading
// underneath using the chart's `x`.
/** The humidity scale spans at least this many points, so a quiet stretch
 * doesn't look like a storm. */
const MIN_SPAN = 20;
/** A state as a number, or undefined if it isn't one (unavailable, unknown). */
function number(state) {
    if (state === undefined)
        return undefined;
    const v = Number.parseFloat(state);
    return Number.isFinite(v) ? v : undefined;
}
/** An ISO timestamp as milliseconds, or undefined if it isn't one. */
function time(value) {
    if (typeof value !== "string")
        return undefined;
    const t = Date.parse(value);
    return Number.isNaN(t) ? undefined : t;
}
/** A sensor's history as readings; non-numbers (unavailable) break the line. */
function toReadings(states) {
    return (states ?? []).map((s) => {
        const v = number(s.s);
        const t = (s.lu ?? s.lc ?? 0) * 1000;
        return v === undefined ? null : { t, v };
    });
}
/** Reads the sensors' history from `from` to `to` from Home Assistant's
 * recorder, as readings per entity. Throws if it can't (no recorder, no access). */
async function readHistory(hass, entityIds, from, to) {
    const history = await hass.callWS({
        type: "history/history_during_period",
        start_time: new Date(from).toISOString(),
        end_time: new Date(to).toISOString(),
        entity_ids: entityIds,
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
    });
    return Object.fromEntries(entityIds.map((id) => [id, toReadings(history[id])]));
}
/** Keeps one sensor's series: the history read once, then the live state
 * appended whenever the card renders with a newer one. */
class Series {
    constructor() {
        this.points = [];
        this.lastT = 0;
    }
    set(history) {
        const end = Math.max(0, ...history.map((p) => p?.t ?? 0));
        const live = this.points.filter((p) => p !== null && p.t > end);
        this.points = [...history, ...live];
        this.lastT = Math.max(this.lastT, ...this.points.map((p) => p?.t ?? 0));
    }
    push(hass, entityId) {
        const state = hass.states[entityId];
        const t = time(state?.last_updated);
        if (!state || t === undefined || t <= this.lastT)
            return;
        this.lastT = t;
        const v = number(state.state);
        this.points.push(v === undefined ? null : { t, v });
    }
    /** Drops readings before `from`, keeping the last one before it: the line
     * starts at its value. */
    trim(from) {
        let first = 0;
        for (let i = 0; i < this.points.length; i++) {
            const p = this.points[i];
            if (p && p.t <= from)
                first = i;
        }
        this.points = this.points.slice(first);
    }
}
/** The bathroom humidity and reference series for a window: the history read
 * once, then live readings. Make a new one when the sensors change. */
class HumidityReadings {
    constructor(humidityId, referenceId) {
        this.humidityId = humidityId;
        this.referenceId = referenceId;
        this.humidity = new Series();
        this.reference = new Series();
    }
    /** Whether these are the readings for these sensors. */
    isFor(humidityId, referenceId) {
        return humidityId === this.humidityId && referenceId === this.referenceId;
    }
    /** Reads the sensors' history from `from` to `to`. Resolves true once read;
     * false without a recorder or access, when the series fill from live
     * readings instead. */
    async read(hass, from, to) {
        const ids = [this.humidityId, this.referenceId].filter((id) => !!id);
        if (!ids.length)
            return false;
        try {
            const history = await readHistory(hass, ids, from, to);
            if (this.humidityId)
                this.humidity.set(history[this.humidityId]);
            if (this.referenceId)
                this.reference.set(history[this.referenceId]);
            return true;
        }
        catch (err) {
            console.warn("mei-humidity-control-card: could not read history", err);
            return false;
        }
    }
    /** Appends the sensors' live states, if newer. */
    push(hass) {
        if (this.humidityId)
            this.humidity.push(hass, this.humidityId);
        if (this.referenceId)
            this.reference.push(hass, this.referenceId);
    }
    /** Drops readings before `from`, as `Series.trim`. */
    trim(from) {
        this.humidity.trim(from);
        this.reference.trim(from);
    }
}
/** Lays out the humidity chart for a time window. Style it with
 * `humidityChartStyles`. */
function humidityChart(input) {
    const { from, to, width: W, height: H, stop } = input;
    const span = to - from;
    // The humidity scale: everything drawn, padded, at least MIN_SPAN tall.
    const values = [...input.humidity, ...input.reference].flatMap((p) => (p ? [p.v] : []));
    if (stop !== undefined)
        values.push(stop);
    values.push(...(input.include ?? []));
    let lo = values.length ? Math.min(...values) - 3 : 40;
    let hi = values.length ? Math.max(...values) + 3 : 90;
    if (hi - lo < MIN_SPAN) {
        const mid = (hi + lo) / 2;
        lo = mid - MIN_SPAN / 2;
        hi = mid + MIN_SPAN / 2;
    }
    const x = (t) => (Math.max(0, Math.min(1, (t - from) / span)) * W).toFixed(1);
    const y = (v) => (H - ((v - lo) / (hi - lo)) * H).toFixed(1);
    const stopLine = stop !== undefined
        ? w `<line class="stop" x1=${input.stopFrom === undefined ? "0" : x(input.stopFrom)} x2=${W} y1=${y(stop)} y2=${y(stop)}></line>`
        : A;
    const lines = [
        ...paths(input.reference, to, x, y).map((d) => w `<path class="reference ${input.referencePaused ? "paused" : ""}" d=${d}></path>`),
        ...paths(input.humidity, to, x, y).map((d) => w `<path class="humidity" d=${d}></path>`),
    ];
    return { x, y, lo, hi, stopLine, lines };
}
/** The series as SVG paths: straight between readings, the last one carried on
 * to `end`; a gap (unavailable) breaks the line. */
function paths(points, end, x, y) {
    const out = [];
    let d = "";
    for (const p of points) {
        if (!p) {
            if (d)
                out.push(d);
            d = "";
        }
        else {
            d += `${d ? " L" : "M"}${x(p.t)},${y(p.v)}`;
        }
    }
    if (d)
        out.push(`${d} H${x(end)}`);
    return out;
}
/** The chart's line styles: the stop line, the reference (and its paused
 * style) and the humidity. */
const humidityChartStyles = i$3 `
  .stop {
    stroke: var(--mhc-stop-color, var(--success-color, #43a047));
    stroke-width: 1;
    stroke-dasharray: 4 4;
    vector-effect: non-scaling-stroke;
  }
  path {
    fill: none;
    stroke-linejoin: round;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
  }
  .reference {
    stroke: var(--secondary-text-color, #727272);
    stroke-width: 1.5;
  }
  .reference.paused {
    stroke-dasharray: 2 3;
    opacity: 0.6;
  }
  .humidity {
    stroke: var(--mhc-color);
    stroke-width: 2.5;
  }
`;

// The graph layout: the helper's name and status, the humidity now, and a small
// graph of the last 60 minutes of humidity and reference from Home Assistant's
// history, with the current run shaded and the stop line drawn.
const GRAPH_MINUTES = 60;
const WINDOW_MS$1 = GRAPH_MINUTES * 60 * 1000;
/** The graph's drawing box; the SVG stretches it to the card's width. */
const W$1 = 240;
const H$1 = 64;
class MeiHumidityControlGraph extends i {
    constructor() {
        super(...arguments);
        /** The card's title and what it calls the reference. */
        this.names = { title: "" };
        this._readings = new HumidityReadings();
    }
    get _ids() {
        if (!this.view)
            return [undefined, undefined];
        return [attrString(this.view, "humidity_sensor"), attrString(this.view, "reference_sensor")];
    }
    willUpdate(changed) {
        if (!this.hass || !changed.has("hass") && !changed.has("view"))
            return;
        const [humidity, reference] = this._ids;
        if (!this._readings.isFor(humidity, reference)) {
            this._readings = new HumidityReadings(humidity, reference);
            void this._readHistory(this._readings);
        }
        this._readings.push(this.hass);
    }
    /** Reads the hour's history once per pair of sensors. Without a recorder the
     * graph fills from live states instead. */
    async _readHistory(readings) {
        if (!this.hass)
            return;
        const now = Date.now();
        // Drawn only if the sensors haven't changed meanwhile.
        if (await readings.read(this.hass, now - WINDOW_MS$1, now) && readings === this._readings) {
            this.requestUpdate();
        }
    }
    render() {
        const view = this.view;
        if (!view || !this.hass)
            return A;
        const now = Date.now();
        const from = now - WINDOW_MS$1;
        this._readings.trim(from);
        const [humidityId] = this._ids;
        const sensorNow = humidityId ? number(this.hass.states[humidityId]?.state) : undefined;
        const humidity = view.greyedBecause === "humidity unavailable" ? undefined : (view.humidity ?? sensorNow);
        const stop = view.running ? attrNumber(view, "stop_target") : undefined;
        const startedAt = view.running ? time(view.attributes.started_at) : undefined;
        const chart = humidityChart({
            from,
            to: now,
            width: W$1,
            height: H$1,
            humidity: this._readings.humidity.points,
            reference: this._readings.reference.points,
            referencePaused: view.referencePaused,
            stop,
            include: humidity === undefined ? [] : [humidity],
        });
        const runX = startedAt !== undefined ? Number(chart.x(startedAt)) : undefined;
        const subtitle = this._subtitle(view, this.names.reference, humidity);
        // The paused note's tooltip says what is pausing the reference.
        const subtitleTitle = (!view.greyedBecause && referencePausedByText(view)) || subtitle;
        const label = view.running && startedAt !== undefined
            ? `${view.label} · ${minutes(now - startedAt)}`
            : view.label;
        return b `
      <div class="graph" title=${attrString(view, "last_decision") ?? ""}>
        <div class="head">
          <div class="who">
            <div class="name">${this.names.title}</div>
            <div class="state">${label}</div>
          </div>
          <div class="now">
            <div class="value">${humidity === undefined ? "–" : `${Math.round(humidity)}%`}</div>
            <div class="sub" title=${subtitleTitle}>${subtitle}</div>
          </div>
        </div>
        <svg
          viewBox="0 0 ${W$1} ${H$1}"
          preserveAspectRatio="none"
          role="img"
          aria-label=${`${this.names.title} humidity over the last hour${humidity === undefined ? "" : `, now ${Math.round(humidity)} percent`}`}
        >
          ${runX !== undefined
            ? w `<rect class="run" x=${runX} y="0" width=${W$1 - runX} height=${H$1}></rect>`
            : A}
          ${chart.stopLine}
          ${chart.lines}
        </svg>
        <div class="legend">
          <span>−${GRAPH_MINUTES} min</span>
          <span class="keys">
            ${this.names.reference ? b `<span class="key-reference">— ${this.names.reference}</span>` : A}
            ${stop !== undefined
            ? b `<span class="key-stop">- - clear at ${Math.round(stop)}%</span>`
            : A}
          </span>
          <span>now</span>
        </div>
      </div>
    `;
    }
    /** The small line under the humidity: why greyed, the paused note, when it
     * goes off, the peak, or how it compares with the reference. */
    _subtitle(view, referenceName, humidity) {
        if (view.greyedBecause)
            return view.greyedBecause;
        if (view.referencePaused)
            return PAUSED_NOTE;
        if (view.value === "manual" || view.value === "not_clearing")
            return view.timeText ?? "";
        const peak = attrNumber(view, "peak_humidity");
        if (view.running && peak !== undefined)
            return `peak ${Math.round(peak)}%`;
        const reference = attrNumber(view, "reference_humidity");
        if (reference !== undefined && humidity !== undefined && referenceName) {
            const gap = Math.round(humidity - reference);
            return `${gap >= 0 ? "+" : ""}${gap} vs ${referenceName}`;
        }
        return "";
    }
}
MeiHumidityControlGraph.properties = {
    hass: { attribute: false },
    view: { attribute: false },
    names: { attribute: false },
};
MeiHumidityControlGraph.styles = [humidityChartStyles, i$3 `
    :host {
      display: block;
      height: 100%;
    }
    .graph {
      height: 100%;
      box-sizing: border-box;
      padding: 12px 14px 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
    }
    .who {
      /* The name and status keep their room; a long subtitle (the paused note)
         is cut instead, with the whole of it in its tooltip. */
      flex: 0 0 auto;
      max-width: 75%;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .name {
      font-size: 14px;
      font-weight: 500;
      line-height: 20px;
      color: var(--primary-text-color);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .state {
      font-size: 12px;
      font-weight: 600;
      line-height: 16px;
      color: var(--mhc-text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .now {
      flex: 0 100 auto;
      min-width: 0;
      text-align: right;
    }
    .value {
      font-size: 22px;
      font-weight: 700;
      line-height: 26px;
      color: var(--primary-text-color);
    }
    .sub {
      font-size: 11px;
      line-height: 14px;
      color: var(--secondary-text-color);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    svg {
      display: block;
      width: 100%;
      flex: 1;
      min-height: 48px;
      overflow: visible;
    }
    .run {
      fill: var(--mhc-soft);
    }
    .legend {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      line-height: 14px;
      color: var(--secondary-text-color);
      white-space: nowrap;
    }
    .keys {
      min-width: 0;
      display: flex;
      gap: 8px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .key-stop {
      color: var(--mhc-stop-color, var(--success-color, #43a047));
    }
    :host([greyed]) .graph {
      opacity: 0.6;
    }
  `];
if (!customElements.get("mei-humidity-control-graph")) {
    customElements.define("mei-humidity-control-graph", MeiHumidityControlGraph);
}
function renderGraph(names, view, hass) {
    return b `<mei-humidity-control-graph
    .hass=${hass}
    .view=${view}
    .names=${names}
    ?greyed=${view.greyed}
  ></mei-humidity-control-graph>`;
}

/** The layouts the card can show; the editor offers these. `rows` is the card's
 * height in dashboard grid rows. */
const LAYOUTS = {
    line: { label: "Line", render: renderLine, rows: 1 },
    gauge: { label: "Gauge", render: renderGauge, rows: 3 },
    graph: {
        label: "Graph (last hour)",
        render: (names, view, ctx) => renderGraph(names, view, ctx.hass),
        rows: 3,
    },
};
const DEFAULT_LAYOUT = "line";

// The card's visual editor: the helper's device, the card's name, the
// reference's name, the layout, and what tap, hold and double tap do.
const LABELS = {
    device: "Humidity control device",
    name: "Name",
    reference_name: "Reference name",
    layout: "Layout",
    tap_action_type: "Tap",
    tap_action: "Tap action",
    hold_action_type: "Hold",
    hold_action: "Hold action",
    double_tap_action_type: "Double tap",
    double_tap_action: "Double tap action",
};
// Home Assistant's action picker can't offer the card's own History action, so
// each gesture gets a choice of History or a Home Assistant action, and the
// picker only for the latter.
const HOME_ASSISTANT = "home_assistant";
const typeKey = (gesture) => `${gesture}_action_type`;
const isHistory = (action) => action.action === HISTORY_ACTION;
/** The Home Assistant action a gesture takes when switched from History, or
 * when its picker is set back to default: its default, or more-info where that
 * is History. */
function homeAssistantDefault(gesture) {
    const action = DEFAULT_ACTIONS[gesture];
    return isHistory(action) ? { action: "more-info" } : action;
}
function actionFields(config) {
    return GESTURES.flatMap((gesture) => [
        {
            name: typeKey(gesture),
            required: true,
            selector: {
                select: {
                    mode: "dropdown",
                    options: [
                        { value: HISTORY_ACTION, label: "History" },
                        { value: HOME_ASSISTANT, label: "Home Assistant action" },
                    ],
                },
            },
        },
        ...(isHistory(actionFor(config, gesture))
            ? []
            : [
                {
                    name: actionKey(gesture),
                    selector: { ui_action: { default_action: homeAssistantDefault(gesture).action } },
                },
            ]),
    ]);
}
/** The form's data for the gestures: each one's type, and its action if that
 * is a Home Assistant one. */
function actionData(config) {
    const data = {};
    for (const gesture of GESTURES) {
        const action = actionFor(config, gesture);
        data[typeKey(gesture)] = isHistory(action) ? HISTORY_ACTION : HOME_ASSISTANT;
        if (!isHistory(action))
            data[actionKey(gesture)] = action;
    }
    return data;
}
/** The card config for the form's `value`: each gesture's action from its type
 * and picker, left out when it is the gesture's default. */
function configFrom(value) {
    const config = { ...value };
    for (const gesture of GESTURES) {
        const type = config[typeKey(gesture)];
        delete config[typeKey(gesture)];
        const picked = config[actionKey(gesture)];
        const action = type === HISTORY_ACTION
            ? { action: HISTORY_ACTION }
            : picked && !isHistory(picked)
                ? picked
                : homeAssistantDefault(gesture);
        if (sameAction(action, DEFAULT_ACTIONS[gesture]))
            delete config[actionKey(gesture)];
        else
            config[actionKey(gesture)] = action;
    }
    return config;
}
const sameAction = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const schema = (config) => [
    { name: "device", required: true, selector: { device: { integration: DOMAIN } } },
    // Optional; left empty, the card uses the device's name.
    { name: "name", selector: { text: {} } },
    // Optional; left empty, the card uses the reference sensor's name.
    { name: "reference_name", selector: { text: {} } },
    {
        name: "layout",
        required: true,
        selector: {
            select: {
                mode: "dropdown",
                options: Object.entries(LAYOUTS).map(([value, { label }]) => ({ value, label })),
            },
        },
    },
    ...actionFields(config),
];
/** ha-form is loaded lazily by the frontend; loading an entities card's editor
 * defines it. */
async function loadHaForm() {
    if (customElements.get("ha-form"))
        return;
    const helpers = await window.loadCardHelpers?.();
    const card = await helpers?.createCardElement({ type: "entities", entities: [] });
    await card?.constructor?.getConfigElement?.();
}
class MeiHumidityControlCardEditor extends i {
    connectedCallback() {
        super.connectedCallback();
        loadHaForm().then(() => this.requestUpdate());
    }
    setConfig(config) {
        this._config = config;
    }
    render() {
        if (!this.hass || !this._config)
            return A;
        return b `
      <ha-form
        .hass=${this.hass}
        .data=${{ layout: DEFAULT_LAYOUT, ...this._config, ...actionData(this._config) }}
        .schema=${schema(this._config)}
        .computeLabel=${(s) => LABELS[s.name] ?? s.name}
        @value-changed=${this._changed}
      ></ha-form>
    `;
    }
    _changed(ev) {
        ev.stopPropagation();
        const config = configFrom({ ...this._config, ...ev.detail.value });
        this._config = config;
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
    }
}
MeiHumidityControlCardEditor.properties = {
    hass: { attribute: false },
    _config: { state: true },
};
if (!customElements.get(`${CARD_TYPE}-editor`)) {
    customElements.define(`${CARD_TYPE}-editor`, MeiHumidityControlCardEditor);
}

// The names the card shows: its title and what it calls the reference. Each
// comes from the card's settings or, where one is unset, from Home Assistant.
/** The one place the card's names are worked out; the layouts take them. */
function cardNames(hass, settings, view) {
    const referenceId = view.attributes.reference_sensor;
    return {
        title: configuredName(settings.name) ?? deviceName(hass, settings.device),
        reference: typeof referenceId === "string" && referenceId
            ? (configuredName(settings.reference_name) ??
                shortName(hass.states[referenceId]?.attributes.friendly_name, referenceId))
            : undefined,
    };
}
/** A name set in the card's settings, trimmed; undefined when nothing is left. */
function configuredName(value) {
    return typeof value === "string" ? value.trim() || undefined : undefined;
}
function deviceName(hass, deviceId) {
    const device = deviceId ? hass.devices?.[deviceId] : undefined;
    return device?.name_by_user || device?.name || "Humidity control";
}
/** "Bedroom humidity" -> "Bedroom": the card's labels are short. */
function shortName(friendly, entityId) {
    const name = typeof friendly === "string" && friendly ? friendly : entityId.split(".")[1];
    return name.replace(/[ _]humidity$/i, "") || name;
}

// The runs the history popup draws: the finished runs and hands-off stretches
// in the Status sensor's `run_log` attribute, and the running run from its
// other attributes.
const RUN_KIND_LABELS = {
    shower: "Shower run",
    humid: "Humid run",
    manual: "Manual run",
};
/** The kind of run each running status is: a not clearing run is a shower run. */
const RUN_STATUS_KINDS = {
    shower: "shower",
    humid: "humid",
    manual: "manual",
    not_clearing: "shower",
};
/** What an end reason says in the run list: "ended: <words>". */
const END_REASON_LABELS = {
    settled: "settled",
    back_to_reference: "back to the reference",
    not_helping: "not helping",
    not_clear_in_time: "not clear in time",
    time_up: "time up",
    extra_time_up: "extra time up",
    overall_cap: "overall cap",
    stopped: "stopped",
    turned_off_by_hand: "turned off by hand",
    hands_off: "hands off",
    became_humid: "became a humid run",
    became_shower: "became a shower run",
};
function isRunKind(v) {
    return typeof v === "string" && v in RUN_KIND_LABELS;
}
function isEndReason(v) {
    return typeof v === "string" && v in END_REASON_LABELS;
}
function parseEntry(entry) {
    if (!entry)
        return undefined;
    const start = time(entry.start);
    if (start === undefined)
        return undefined;
    const end = time(entry.end);
    if (entry.kind === "hands_off")
        return { handsOff: { start, end } };
    if (!isRunKind(entry.kind) || end === undefined)
        return undefined;
    const notClearingAt = time(entry.not_clearing_at);
    return {
        run: {
            kind: entry.kind,
            status: notClearingAt === undefined ? entry.kind : "not_clearing",
            start,
            end,
            notClearingAt,
            peak: typeof entry.peak === "number" ? entry.peak : undefined,
            endReason: isEndReason(entry.end_reason) ? entry.end_reason : undefined,
            decision: typeof entry.decision === "string" ? entry.decision : undefined,
        },
    };
}
/** The finished runs and hands-off stretches in the Status sensor's
 * `run_log`. Entries that can't be read are left out. */
function readRunLog(view) {
    const log = view.attributes.run_log;
    const runs = [];
    const handsOff = [];
    if (Array.isArray(log)) {
        for (const entry of log) {
            const parsed = parseEntry(entry);
            if (parsed && "run" in parsed)
                runs.push(parsed.run);
            else if (parsed)
                handsOff.push(parsed.handsOff);
        }
    }
    const byStart = (a, b) => a.start - b.start;
    return { runs: runs.sort(byStart), handsOff: handsOff.sort(byStart) };
}
/** The running run, from the Status sensor's attributes. */
function runningRun(view) {
    if (!view.running || !isRunStatus(view.value))
        return undefined;
    const start = time(view.attributes.started_at);
    if (start === undefined)
        return undefined;
    return {
        kind: RUN_STATUS_KINDS[view.value],
        status: view.value,
        start,
        peak: attrNumber(view, "peak_humidity"),
        notClearingAt: time(view.attributes.not_clearing_at),
    };
}

// One colour per status, from the theme's colour variables. They are spaced in
// lightness as well as hue (OKLCH L with the default theme colours: manual 0.84,
// shower 0.76, idle 0.70, not clearing 0.58, humid 0.55, hands off 0.48), so they
// stay apart for colour-blind viewers. `--mhc-color` is the state's colour,
// `--mhc-soft` its tint behind the icon. Override `--mhc-<status>-color` in a theme
// to change one. Each status's own colour is also `--mhc-<status>` (e.g.
// `--mhc-not-clearing`), for drawing runs of several kinds at once.
//
// Text in the state's colour uses `--mhc-text`: the colour mixed half and half
// with the theme's text colour. The light colours (amber, the shower blue) are
// unreadable as text on white on their own (about 1.6:1 and 2.1:1); mixed, every
// state is at least 4.9:1 on white and 6.1:1 on the dark card, while keeping its
// hue. Fills, ticks and icons keep `--mhc-color`.
/** Each status's own colour variable, set in `statusColors`. */
const STATUS_COLORS = {
    idle: "--mhc-idle",
    manual: "--mhc-manual",
    shower: "--mhc-shower",
    not_clearing: "--mhc-not-clearing",
    humid: "--mhc-humid",
    hands_off: "--mhc-hands-off",
};
/** Sets `property` to each status's colour on the elements `selector` picks
 * for that status, e.g. `.status-${status}`. */
function statusColorRules(selector, property) {
    return r$2(Object.entries(STATUS_COLORS)
        .map(([status, color]) => `${selector(status)} { ${property}: var(${color}); }`)
        .join("\n"));
}
const statusColors = i$3 `
  :host {
    --mhc-idle: var(--mhc-idle-color, var(--grey-color, #9e9e9e));
    --mhc-manual: var(--mhc-manual-color, var(--amber-color, #ffc107));
    --mhc-shower: var(
      --mhc-shower-color,
      color-mix(in oklab, var(--blue-color, #2196f3) 70%, white)
    );
    --mhc-not-clearing: var(
      --mhc-not-clearing-color,
      color-mix(in oklab, var(--red-color, #f44336) 90%, black)
    );
    --mhc-humid: var(
      --mhc-humid-color,
      color-mix(in oklab, var(--teal-color, #009688) 90%, black)
    );
    --mhc-hands-off: var(--mhc-hands-off-color, var(--deep-purple-color, #6e41ab));
    --mhc-color: var(--mhc-idle);
  }
  ${statusColorRules((status) => `:host([status="${status}"])`, "--mhc-color")}
  :host([greyed]) {
    --mhc-color: var(--disabled-text-color, #bdbdbd);
  }
  :host {
    --mhc-soft: color-mix(in srgb, var(--mhc-color) 20%, transparent);
    --mhc-text: color-mix(in oklab, var(--mhc-color) 50%, var(--primary-text-color));
  }
`;

// The history popup: the History action's dialog. It shows the last 24 hours
// of bathroom humidity and the reference, read once from Home Assistant's
// history when it opens and kept up to date with live readings, with the
// runs shaded on the graph and listed underneath.
//
// It is opened through Home Assistant's dialog manager (`show-dialog`), which
// gives it `hass`, keeps it updated, and closes it on Back. The dialog itself
// is a native modal `<dialog>`: Esc and the close button close it, and it
// fills the screen on a phone.
const HISTORY_DIALOG = "mei-humidity-control-history";
/** The popup's fixed range. */
const HISTORY_HOURS = 24;
const WINDOW_MS = HISTORY_HOURS * 60 * 60 * 1000;
/** The graph's drawing box; the SVG stretches it to the dialog's width. */
const W = 1000;
const H = 300;
/** Hour marks under the graph, every this many hours. */
const MARK_HOURS = 3;
/** Humidity grid lines, every this many percent. */
const GRID_STEP = 10;
const TICK_MS$1 = 30 * 1000;
/** Where a run's band starts: its start, cut to the window (it may have begun
 * before the 24 hours), as hands-off stretches are. */
function shownFrom(run, now) {
    return Math.max(run.start, now - WINDOW_MS);
}
/** The id of the hatching pattern that hands-off stretches are filled with. */
const HATCH = "mhc-hands-off-hatch";
/** The reading in force at `t`: the last one at or before it. */
function readingAt(points, t) {
    let found = null;
    for (const p of points) {
        if (p && p.t > t)
            break;
        found = p;
    }
    return found;
}
/** A run's name in the run list. */
function runName(run) {
    const name = RUN_KIND_LABELS[run.kind];
    return run.status === "not_clearing" ? `${name} · not clearing` : name;
}
/** A run's name at time `t` in the tooltip: a shower run is "not clearing"
 * only from when it went not clearing. */
function runNameAt(run, t) {
    const name = RUN_KIND_LABELS[run.kind];
    return run.notClearingAt !== undefined && t >= run.notClearingAt ? `${name} · not clearing` : name;
}
/** Opens the history popup for a card, through Home Assistant's dialog manager. */
function openHistory(from, params) {
    from.dispatchEvent(new CustomEvent("show-dialog", {
        detail: {
            dialogTag: HISTORY_DIALOG,
            dialogImport: () => Promise.resolve(),
            dialogParams: params,
        },
        bubbles: true,
        composed: true,
    }));
}
class MeiHumidityControlHistory extends i {
    constructor() {
        super(...arguments);
        this._readings = new HumidityReadings();
    }
    /** Called by Home Assistant's dialog manager. */
    async showDialog(params) {
        this._params = params;
        this._hoverT = undefined;
        this._pointed = undefined;
        const view = this._view;
        this._readings = view
            ? new HumidityReadings(attrString(view, "humidity_sensor"), attrString(view, "reference_sensor"))
            : new HumidityReadings();
        void this._readHistory(this._readings);
        window.clearInterval(this._timer);
        // "now" and the running run's minutes move on without a state change.
        this._timer = window.setInterval(() => this.requestUpdate(), TICK_MS$1);
        await this.updateComplete;
        const dialog = this.renderRoot.querySelector("dialog");
        if (dialog && !dialog.open)
            dialog.showModal();
    }
    /** Called by Home Assistant's dialog manager, e.g. on Back. */
    closeDialog() {
        this.renderRoot.querySelector("dialog")?.close();
        return true;
    }
    disconnectedCallback() {
        super.disconnectedCallback();
        window.clearInterval(this._timer);
    }
    get _view() {
        if (!this._params || !this.hass)
            return undefined;
        return readStatus(this.hass.states[this._params.statusId], Date.now());
    }
    /** Reads the day's history once, on opening. Without a recorder the graph
     * fills from live readings instead. */
    async _readHistory(readings) {
        if (!this.hass)
            return;
        const now = Date.now();
        // Drawn only if the popup hasn't been opened again meanwhile.
        if (await readings.read(this.hass, now - WINDOW_MS, now) && readings === this._readings) {
            this.requestUpdate();
        }
    }
    willUpdate() {
        if (this.hass)
            this._readings.push(this.hass);
    }
    _closed() {
        this._params = undefined;
        window.clearInterval(this._timer);
        this.dispatchEvent(new CustomEvent("dialog-closed", {
            detail: { dialog: HISTORY_DIALOG },
            bubbles: true,
            composed: true,
        }));
    }
    _close() {
        this.closeDialog();
    }
    _time(t) {
        return new Date(t).toLocaleTimeString(this.hass?.language, {
            hour: "2-digit",
            minute: "2-digit",
        });
    }
    _pointerMove(ev, from) {
        const box = ev.currentTarget.getBoundingClientRect();
        if (!box.width)
            return;
        const f = Math.max(0, Math.min(1, (ev.clientX - box.left) / box.width));
        this._hoverT = from + f * WINDOW_MS;
    }
    _pointerLeave() {
        this._hoverT = undefined;
    }
    /** Hovering a row points at its run on the graph: the run's band is marked
     * and the cursor and tooltip sit in its middle. */
    _pointAt(run, now) {
        this._pointed = run;
        this._hoverT = run ? (shownFrom(run, now) + (run.end ?? now)) / 2 : undefined;
    }
    render() {
        const view = this._view;
        if (!view || !this._params || !this.hass)
            return A;
        this.setAttribute("status", view.value);
        const names = cardNames(this.hass, this._params.settings, view);
        const now = Date.now();
        const from = now - WINDOW_MS;
        this._readings.trim(from);
        const running = runningRun(view);
        const log = readRunLog(view);
        const runs = [...log.runs, ...(running ? [running] : [])];
        // Hands-off stretches, cut to the window (one may have begun days ago).
        const handsOff = log.handsOff
            .map((h) => ({ start: shownFrom(h, now), end: h.end ?? now }))
            .filter((h) => h.end > h.start);
        const stop = running ? attrNumber(view, "stop_target") : undefined;
        const humidityNow = view.greyedBecause === "humidity unavailable" ? undefined : view.humidity;
        const chart = humidityChart({
            from,
            to: now,
            width: W,
            height: H,
            humidity: this._readings.humidity.points,
            reference: this._readings.reference.points,
            referencePaused: view.referencePaused,
            stop,
            stopFrom: running?.start,
            include: humidityNow === undefined ? [] : [humidityNow],
        });
        const grid = [];
        for (let v = Math.ceil(chart.lo / GRID_STEP) * GRID_STEP; v <= chart.hi; v += GRID_STEP)
            grid.push(v);
        const marks = [];
        for (let h = HISTORY_HOURS; h > 0; h -= MARK_HOURS)
            marks.push(now - h * 60 * 60 * 1000);
        return b `<dialog
      aria-label=${`${names.title} humidity history`}
      @close=${this._closed}
    >
      <div class="content">
        <header>
          <button class="close" aria-label="Close" title="Close" @click=${this._close}>×</button>
          <div class="title">
            <h2>${names.title}</h2>
            <div class="sub">Humidity, last ${HISTORY_HOURS} hours</div>
          </div>
          <div class="now">
            <div class="value">${humidityNow === undefined ? "–" : `${Math.round(humidityNow)}%`}</div>
            <div class="state">${view.label}${running ? ` · ${minutes(now - running.start)}` : ""}</div>
          </div>
        </header>
        <div class="chart">
          <div class="plot">
            <svg
              viewBox="0 0 ${W} ${H}"
              preserveAspectRatio="none"
              role="img"
              aria-label=${`${names.title} humidity over the last ${HISTORY_HOURS} hours`}
              @pointermove=${(ev) => this._pointerMove(ev, from)}
              @pointerleave=${this._pointerLeave}
            >
              <defs>
                <pattern id=${HATCH} patternUnits="userSpaceOnUse" width="10" height="10" patternTransform="rotate(45)">
                  <line class="hatch" x1="0" y1="0" x2="0" y2="10"></line>
                </pattern>
              </defs>
              ${grid.map((v) => w `<line class="grid" x1="0" x2=${W} y1=${chart.y(v)} y2=${chart.y(v)}></line>`)}
              ${handsOff.map((h) => w `<rect
                  class="hands-off"
                  x=${chart.x(h.start)}
                  y="0"
                  width=${Math.max(Number(chart.x(h.end)) - Number(chart.x(h.start)), 0)}
                  height=${H}
                  fill="url(#${HATCH})"
                  aria-label="hands off"
                ></rect>`)}
              ${runs.map((run) => this._band(run, chart.x, now, this._samePointed(run)))}
              ${chart.stopLine}
              ${chart.lines}
              ${this._hoverT === undefined
            ? A
            : w `<line class="cursor" x1=${chart.x(this._hoverT)} x2=${chart.x(this._hoverT)} y1="0" y2=${H}></line>`}
            </svg>
            ${handsOff.map((h) => b `<span class="hands-off-label" style="left:${((h.start - from) / WINDOW_MS) * 100}%"
                  >hands off</span
                >`)}
            <div class="scale" aria-hidden="true">
              ${grid.map((v) => b `<span style="top:${(Number(chart.y(v)) / H) * 100}%">${v}%</span>`)}
            </div>
            ${this._tooltip(names, runs, now)}
          </div>
          <div class="marks" aria-hidden="true">
            ${marks.map((t, i) => b `<span class=${i % 2 ? "minor" : ""} style="left:${((t - from) / WINDOW_MS) * 100}%"
                  >${this._time(t)}</span
                >`)}
            <span class="end">now</span>
          </div>
        </div>
        <div class="keys">
          <span class="key-humidity">— ${names.title}</span>
          ${names.reference
            ? b `<span class="key-reference">— ${names.reference} (reference)</span>`
            : A}
          ${stop !== undefined
            ? b `<span class="key-stop">- - clear at ${Math.round(stop)}%</span>`
            : A}
        </div>
        <h3>Runs in the last ${HISTORY_HOURS} hours</h3>
        ${runs.length
            ? b `<ul>
              ${[...runs].reverse().map((run) => this._row(run, now))}
            </ul>`
            : b `<p class="empty">No runs in the last ${HISTORY_HOURS} hours</p>`}
      </div>
    </dialog>`;
    }
    /** A run's shading on the graph, in its status colour. A shower run that
     * went not clearing is shaded as a shower run up to then and red after. */
    _band(run, x, now, pointed) {
        const end = run.end ?? now;
        const split = run.notClearingAt;
        const x1 = Number(x(shownFrom(run, now)));
        const x2 = Number(x(split ?? end));
        const label = `${RUN_KIND_LABELS[run.kind]}, ${run.end === undefined ? "running" : "ended"}`;
        const classes = `${run.end === undefined ? "running" : ""} ${pointed ? "pointed" : ""}`;
        return w `<rect
      class="run status-${split === undefined ? run.status : run.kind} ${classes}"
      x=${x1}
      y="0"
      width=${Math.max(x2 - x1, 0)}
      height=${H}
      aria-label=${label}
    ></rect>${split === undefined
            ? A
            : w `<rect
          class="not-clearing status-not_clearing ${classes}"
          x=${x2}
          y="0"
          width=${Math.max(Number(x(end)) - x2, 0)}
          height=${H}
          aria-label=${`${RUN_KIND_LABELS[run.kind]}, not clearing`}
        ></rect>`}`;
    }
    /** A run's row in the run list: start, kind, length, peak and how it ended. */
    _row(run, now) {
        const length = minutes((run.end ?? now) - run.start);
        const details = [run.end === undefined ? `${length} so far` : length];
        if (run.peak !== undefined)
            details.push(`peak ${Math.round(run.peak)}%`);
        const reason = run.endReason && END_REASON_LABELS[run.endReason];
        return b `<li
      class="status-${run.status}"
      title=${run.decision ?? A}
      @pointerenter=${() => this._pointAt(run, now)}
      @pointerleave=${() => this._pointAt(undefined, now)}
    >
      <span class="start">${this._time(run.start)}</span>
      <span class="dot"></span>
      <span class="what"
        ><span class="kind">${runName(run)}</span>
        <span class="details">· ${details.join(" · ")}</span></span
      >
      <span class="end"
        >${run.end === undefined
            ? b `<span class="running">running</span>`
            : reason
                ? `ended: ${reason}`
                : A}</span
      >
    </li>`;
    }
    /** Whether `run` is the run whose row the pointer is over. Runs are rebuilt
     * on every render, so they are matched by kind and start. */
    _samePointed(run) {
        const p = this._pointed;
        return !!p && p.kind === run.kind && p.start === run.start;
    }
    /** The readings and run at the time the pointer is over. */
    _tooltip(names, runs, now) {
        const t = this._hoverT;
        if (t === undefined)
            return A;
        const humidity = readingAt(this._readings.humidity.points, t);
        const reference = names.reference ? readingAt(this._readings.reference.points, t) : null;
        const run = runs.find((r) => t >= r.start && t <= (r.end ?? now));
        const left = ((t - (now - WINDOW_MS)) / WINDOW_MS) * 100;
        return b `<div
      class="tooltip ${left > 60 ? "left" : ""}"
      role="tooltip"
      style="left:${left}%"
    >
      <div><b>${this._time(t)}</b> · ${humidity ? `${Math.round(humidity.v)}%` : "–"}</div>
      ${names.reference
            ? b `<div>${names.reference} ${reference ? `${Math.round(reference.v)}%` : "–"}</div>`
            : A}
      ${run ? b `<div class="run-name status-${run.status}">${runNameAt(run, t)}</div>` : A}
    </div>`;
    }
}
MeiHumidityControlHistory.properties = {
    hass: { attribute: false },
    _params: { state: true },
    _hoverT: { state: true },
    _pointed: { state: true },
};
MeiHumidityControlHistory.styles = [
    statusColors,
    humidityChartStyles,
    i$3 `
      dialog {
        width: min(860px, calc(100vw - 32px));
        max-width: none;
        max-height: calc(100vh - 32px);
        box-sizing: border-box;
        padding: 0;
        border: none;
        border-radius: var(--ha-dialog-border-radius, 24px);
        background: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
        color: var(--primary-text-color);
        font-family: var(--ha-font-family-body, inherit);
        overflow: auto;
      }
      .content {
        padding-bottom: 16px;
      }
      dialog::backdrop {
        background: var(--ha-dialog-scrim-color, rgba(0, 0, 0, 0.32));
      }
      /* Full screen on a phone, as Home Assistant's own dialogs. The content
       * scrolls inside the padding, so it never shows under the system bars. */
      @media (max-width: 450px), (max-height: 500px) {
        dialog {
          width: 100vw;
          height: 100vh;
          max-height: none;
          margin: 0;
          border-radius: 0;
          padding: var(--safe-area-inset-top, 0px) var(--safe-area-inset-right, 0px)
            var(--safe-area-inset-bottom, 0px) var(--safe-area-inset-left, 0px);
          overflow: hidden;
        }
        .content {
          height: 100%;
          box-sizing: border-box;
          overflow: auto;
        }
      }
      header {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 16px 4px;
      }
      .close {
        width: 44px;
        height: 44px;
        flex: none;
        border: 0;
        border-radius: 50%;
        background: none;
        color: inherit;
        font-size: 24px;
        cursor: pointer;
      }
      .close:hover {
        background: color-mix(in srgb, currentColor 8%, transparent);
      }
      .title {
        flex: 1;
        min-width: 0;
      }
      h2 {
        margin: 0;
        font-size: 20px;
        font-weight: 500;
        line-height: 1.2;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sub {
        font-size: 13px;
        color: var(--secondary-text-color);
      }
      .now {
        text-align: right;
      }
      .now .value {
        font-size: 24px;
        font-weight: 700;
        line-height: 1.1;
      }
      .now .state {
        font-size: 12px;
        font-weight: 600;
        color: var(--mhc-text);
      }
      .chart {
        margin: 8px 16px 0;
        padding-left: 36px;
      }
      .plot {
        position: relative;
      }
      .grid {
        stroke: var(--divider-color, rgba(0, 0, 0, 0.12));
        stroke-width: 1;
        vector-effect: non-scaling-stroke;
      }
      .scale span {
        position: absolute;
        left: -36px;
        width: 30px;
        transform: translateY(-50%);
        text-align: right;
        font-size: 11px;
        color: var(--secondary-text-color);
      }
      svg {
        display: block;
        width: 100%;
        height: 260px;
        overflow: visible;
      }
      .run,
      .not-clearing {
        fill-opacity: 0.25;
      }
      .run.running,
      .not-clearing.running {
        fill-opacity: 0.35;
      }
      .run.pointed,
      .not-clearing.pointed {
        fill-opacity: 0.55;
      }
      ${statusColorRules((status) => `.status-${status}`, "--mhc-run")}
      .run,
      .not-clearing {
        fill: var(--mhc-run);
      }
      .hatch {
        stroke: var(--mhc-hands-off);
        stroke-opacity: 0.3;
        stroke-width: 3;
      }
      .hands-off-label {
        position: absolute;
        top: 4px;
        margin-left: 4px;
        pointer-events: none;
        font-size: 11px;
        white-space: nowrap;
        color: color-mix(in oklab, var(--mhc-hands-off) 60%, var(--secondary-text-color));
      }
      .cursor {
        stroke: var(--secondary-text-color, #727272);
        stroke-width: 1;
        vector-effect: non-scaling-stroke;
      }
      .tooltip {
        position: absolute;
        top: 8px;
        margin-left: 12px;
        pointer-events: none;
        padding: 6px 9px;
        border-radius: 8px;
        background: var(--card-background-color, #fff);
        border: 1px solid var(--divider-color, #ccc);
        font-size: 12px;
        line-height: 1.4;
        white-space: nowrap;
      }
      .tooltip.left {
        transform: translateX(-100%);
        margin-left: -12px;
      }
      .run-name {
        font-weight: 600;
        color: color-mix(in oklab, var(--mhc-run) 50%, var(--primary-text-color));
      }
      .marks {
        position: relative;
        height: 16px;
        margin-top: 4px;
        font-size: 11px;
        color: var(--secondary-text-color);
      }
      .marks span {
        position: absolute;
        transform: translateX(-50%);
        white-space: nowrap;
      }
      .marks span:first-child {
        transform: none;
      }
      .marks .end {
        right: 0;
        transform: none;
      }
      .keys {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 16px;
        padding: 8px 24px 0;
        font-size: 12px;
        color: var(--secondary-text-color);
      }
      .key-humidity {
        color: var(--mhc-text);
      }
      .key-stop {
        color: var(--mhc-stop-color, var(--success-color, #43a047));
      }
      h3 {
        margin: 16px 24px 4px;
        font-size: 14px;
        font-weight: 500;
      }
      .empty {
        margin: 4px 24px;
        font-size: 13px;
        color: var(--secondary-text-color);
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0 16px;
      }
      li {
        display: grid;
        grid-template-columns: 48px 10px minmax(0, 1fr) auto;
        gap: 10px;
        align-items: center;
        padding: 8px;
        border-top: 1px solid var(--divider-color, #e0e0e0);
        font-size: 14px;
      }
      li[title] {
        cursor: default;
      }
      li:hover {
        background: color-mix(in srgb, var(--mhc-run) 10%, transparent);
      }
      .start {
        color: var(--secondary-text-color);
        font-variant-numeric: tabular-nums;
      }
      .dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: var(--mhc-run);
      }
      .kind {
        font-weight: 600;
      }
      .details,
      li .end {
        font-size: 13px;
        color: var(--secondary-text-color);
      }
      .running {
        font-weight: 600;
        color: color-mix(in oklab, var(--mhc-run) 50%, var(--primary-text-color));
      }
      @media (max-width: 450px) {
        .marks .minor {
          display: none;
        }
        li {
          grid-template-columns: 44px 10px minmax(0, 1fr);
        }
        li .end {
          grid-column: 3;
        }
      }
    `,
];
if (!customElements.get(HISTORY_DIALOG)) {
    customElements.define(HISTORY_DIALOG, MeiHumidityControlHistory);
}

// custom:mei-humidity-control-card: one card per Humidity control helper,
// configured with the helper's device and a layout. It finds the helper's
// entities itself from the device.
const TICK_MS = 30 * 1000;
class MeiHumidityControlCard extends i {
    constructor() {
        super(...arguments);
        this._gestures = new GestureHandler((gesture) => this._handleAction(gesture), () => actionFor(this._config ?? {}, "double_tap").action !== NO_ACTION);
    }
    static getConfigElement() {
        return document.createElement(`${CARD_TYPE}-editor`);
    }
    static getStubConfig(hass) {
        return { type: `custom:${CARD_TYPE}`, device: firstDevice(hass), layout: DEFAULT_LAYOUT };
    }
    setConfig(config) {
        if (!config)
            throw new Error("Invalid configuration");
        if (config.layout && !(config.layout in LAYOUTS)) {
            throw new Error(`Unknown layout: ${config.layout}`);
        }
        this._config = config;
    }
    get _layout() {
        return LAYOUTS[this._config?.layout ?? DEFAULT_LAYOUT];
    }
    getCardSize() {
        return this._layout.rows;
    }
    getGridOptions() {
        const rows = this._layout.rows;
        return { columns: 6, rows, min_columns: 4, min_rows: rows };
    }
    connectedCallback() {
        super.connectedCallback();
        // Times in the text ("18 min") and staleness move on without a state change.
        this._timer = window.setInterval(() => this.requestUpdate(), TICK_MS);
    }
    disconnectedCallback() {
        super.disconnectedCallback();
        window.clearInterval(this._timer);
        this._gestures.cancel();
    }
    get _statusEntity() {
        return this.hass ? findEntity(this.hass, this._config?.device, "status") : undefined;
    }
    shouldUpdate(changed) {
        if (!changed.has("hass") || changed.size > 1)
            return true;
        const old = changed.get("hass");
        const id = this._statusEntity;
        const device = this._config?.device;
        return (!old ||
            !id ||
            old.states[id] !== this.hass.states[id] ||
            // The Run button's label follows the manual run time.
            this._manualRunTimeChanged(old) ||
            (device !== undefined && old.devices?.[device] !== this.hass.devices?.[device]));
    }
    render() {
        if (!this._config || !this.hass)
            return A;
        const id = this._statusEntity;
        if (!id) {
            this.removeAttribute("status");
            return b `<ha-card><div class="hint">
        Choose a Humidity control device in the card's settings.
      </div></ha-card>`;
        }
        const view = readStatus(this.hass.states[id], Date.now());
        this.setAttribute("status", view.value);
        this.toggleAttribute("greyed", view.greyed);
        const device = this._config.device;
        const names = cardNames(this.hass, this._config, view);
        const ctx = {
            hass: this.hass,
            controls: controlsFor(view, this.hass, device),
            call: (control) => this._call(control),
        };
        return b `
      <ha-card
        tabindex="0"
        @pointerdown=${this._gestures.pointerDown}
        @pointerup=${this._gestures.pointerEnd}
        @pointercancel=${this._gestures.pointerEnd}
        @pointerleave=${this._gestures.pointerEnd}
        @click=${this._gestures.click}
        @contextmenu=${this._gestures.contextMenu}
        @keydown=${this._gestures.keyDown}
      >
        ${this._layout.render(names, view, ctx)}
      </ha-card>
    `;
    }
    _manualRunTimeChanged(old) {
        const id = manualRunTimeEntity(this.hass, this._config?.device);
        return id !== undefined && old.states[id] !== this.hass.states[id];
    }
    _call(control) {
        this.hass?.callService(control.domain, control.service, { entity_id: control.entityId });
    }
    /** Carries out what the card's config sets for `gesture`. History is the
     * card's own; any other action goes to Home Assistant with the card's config,
     * its `entity` the Status sensor (what more-info opens). */
    _handleAction(gesture) {
        const id = this._statusEntity;
        if (!this._config || !id)
            return;
        const action = actionFor(this._config, gesture);
        if (action.action === NO_ACTION)
            return;
        if (action.action === HISTORY_ACTION) {
            this._openHistory(id);
            return;
        }
        const config = { ...this._config, entity: id };
        for (const g of GESTURES)
            config[actionKey(g)] = actionFor(this._config, g);
        this.dispatchEvent(new CustomEvent("hass-action", {
            detail: { config, action: gesture },
            bubbles: true,
            composed: true,
        }));
    }
    /** The History action: the history popup. */
    _openHistory(statusId) {
        const { device, name, reference_name } = this._config ?? {};
        openHistory(this, { statusId, settings: { device, name, reference_name } });
    }
}
MeiHumidityControlCard.properties = {
    hass: { attribute: false },
    _config: { state: true },
};
MeiHumidityControlCard.styles = [
    statusColors,
    lineStyles,
    gaugeStyles,
    i$3 `
      /* Fill the cell Home Assistant's sections view sizes from getGridOptions()
         (#29); in masonry view the parent has no height and the card keeps its
         content's. */
      :host {
        display: block;
        height: 100%;
      }
      ha-card {
        cursor: pointer;
        height: 100%;
        box-sizing: border-box;
      }
      .hint {
        padding: 16px;
        color: var(--secondary-text-color);
        font-size: 14px;
      }
    `,
];
if (!customElements.get(CARD_TYPE)) {
    customElements.define(CARD_TYPE, MeiHumidityControlCard);
}
window.customCards = window.customCards ?? [];
if (!window.customCards.some((c) => c.type === CARD_TYPE)) {
    window.customCards.push({
        type: CARD_TYPE,
        name: "Humidity control",
        description: "What a meiHumidityControl helper is doing with the bathroom fan, and why.",
        preview: true,
    });
}
