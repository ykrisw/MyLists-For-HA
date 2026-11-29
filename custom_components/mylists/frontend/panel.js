/* MyLists For HA 1.2.4 */
class MyListsPanel extends HTMLElement {
  constructor() {
    super(); this.attachShadow({mode:"open"});
    this.edit=false; this.active=null; this.data=null; this.busy=false; this.prefs={size:'large',language:null};
  }
  set hass(value) {
    this._hass=value;
    if (!this.started && this.isConnected) this.start();
  }
  connectedCallback(){if(this._hass&&!this.started)this.start();}
  disconnectedCallback(){clearInterval(this.timer);this.pendingDelete?.remove();this.pendingDelete=null;this.started=false;}
  async start(){this.started=true;this.loadPrefs();await this.refresh();if(this.isConnected)this.timer=setInterval(()=>this.refresh(),2500);}
  get pl(){return (this.prefs.language||this._hass?.language||navigator.language).startsWith("pl");}
  loadPrefs(){
    try{const p=JSON.parse(localStorage.getItem(this.prefKey)||"{}");this.prefs={size:["small","medium","large"].includes(p.size)?p.size:"large",language:["pl","en"].includes(p.language)?p.language:null};}catch(e){}
  }
  get prefKey(){return "mylists.preferences."+ (this._hass?.user?.id||"default");}
  setPref(key,value){this.prefs[key]=value;try{localStorage.setItem(this.prefKey,JSON.stringify(this.prefs));}catch(e){}this.render();}
  selector(label,key,choices){
    const select=document.createElement("select");select.className="language-select";select.setAttribute("aria-label",label);select.title=label;
    for(const [value,title] of choices){const option=this.node("option",title);option.value=value;select.append(option);}
    select.value=this.prefs[key]|| (this.pl?"pl":"en");
    select.onchange=()=>this.setPref(key,select.value);return select;
  }
  t(pl,en){return this.pl?pl:en;}
  async refresh(){
    if(this.busy||this.pendingDelete||!this._hass)return;
    try {
      const d=await this._hass.callWS({type:"mylists/get"});
      if(!this.busy&&!this.pendingDelete&&(!this.data||d.revision>this.data.revision)){this.data=d;this.render();}
    }catch(e){if(!this.data){this.error=e.message||String(e);this.render();}}
  }
  async act(op,args={}){
    if(this.busy)return;
    this.busy=true;
    try{this.data=await this._hass.callWS({type:"mylists/mutate",op,args});}
    catch(e){alert(e.message||String(e));}
    finally{this.busy=false;this.render();}
  }
  node(tag,txt,cls){
    const e=document.createElement(tag);
    if(txt!==undefined)e.textContent=txt;
    if(cls)e.className=cls;return e;
  }
  button(txt,fn,cls="",label=txt){
    const e=this.node("button",txt,cls);e.type="button";e.title=label;
    e.setAttribute("aria-label",label);e.onclick=fn;return e;
  }
  rename(op,args,old){
    if(!this.edit)return;
    this.nameDialog(this.t("Nowa nazwa","New name"),old,v=>{
      if(this.edit&&v!==old)this.act(op,{...args,name:v});
    });
  }
  nameDialog(title,old,onSave){
    if(this.busy||this.pendingDelete)return;
    const root=this.shadowRoot, previous=root.activeElement;
    const overlay=this.node("div",undefined,"delete-confirm");
    const dialog=this.node("div",undefined,"delete-dialog name-dialog");
    dialog.setAttribute("role","dialog");dialog.setAttribute("aria-modal","true");
    dialog.setAttribute("aria-label",title);
    const form=this.node("form");
    form.append(this.node("p",title));
    const input=document.createElement("input");
    input.type="text";input.value=old;input.maxLength=120;input.required=true;
    input.setAttribute("aria-label",title);
    form.append(input);
    const actions=this.node("div",undefined,"delete-actions");
    const close=()=>{overlay.remove();this.pendingDelete=null;previous?.focus();};
    const cancel=this.button(this.t("Anuluj","Cancel"),close);
    const save=this.node("button",this.t("Zapisz","Save"),"active");save.type="submit";
    save.disabled=!input.value.trim();
    input.oninput=()=>{save.disabled=!input.value.trim();};
    actions.append(cancel,save);form.append(actions);dialog.append(form);overlay.append(dialog);
    form.onsubmit=e=>{e.preventDefault();e.stopPropagation();const v=input.value.trim();if(!v)return;close();onSave(v);};
    overlay.onclick=e=>{if(e.target===overlay)close();};
    overlay.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==="Escape"){e.preventDefault();close();}
      if(e.key==="Tab"){
        const controls=[input,cancel,save].filter(x=>!x.disabled);
        const i=controls.indexOf(root.activeElement);
        e.preventDefault();controls[(i+(e.shiftKey?-1:1)+controls.length)%controls.length].focus();
      }
    };
    this.pendingDelete=overlay;root.append(overlay);input.focus();input.select();
  }
  remove(op,args,label){
    if(!this.edit||this.busy)return;
    const root=this.shadowRoot;
    if(root.querySelector(".delete-confirm"))return;
    const overlay=this.node("div",undefined,"delete-confirm");
    const dialog=this.node("div",undefined,"delete-dialog");
    dialog.setAttribute("role","alertdialog");dialog.setAttribute("aria-modal","true");
    dialog.setAttribute("aria-label",this.t("Potwierdzenie usunięcia","Confirm deletion"));
    dialog.append(this.node("p",this.t("Usunąć trwale: ","Permanently delete: ")+label+"?"));
    const actions=this.node("div",undefined,"delete-actions");
    const close=()=>{overlay.remove();this.pendingDelete=null;};
    const cancel=this.button(this.t("Anuluj","Cancel"),close);
    const accept=this.button(this.t("Usuń","Delete"),()=>{close();if(this.edit)this.act(op,args);},"danger");
    actions.append(cancel,accept);dialog.append(actions);overlay.append(dialog);
    overlay.onclick=e=>{if(e.target===overlay)close();};
    overlay.onkeydown=e=>{if(e.key==="Escape"){e.preventDefault();close();}if(e.key==="Tab"){e.preventDefault();(root.activeElement===cancel?accept:cancel).focus();}};
    this.pendingDelete=overlay;root.append(overlay);cancel.focus();
  }
  controls(parent,op,args,label,moveOp){
    parent.append(this.button("✎",()=>this.rename(op,args,label),"icon",this.t("Zmień nazwę","Rename")));
    if(moveOp)for(const dir of [-1,1])parent.append(this.button(dir<0?"↑":"↓",()=>this.act(moveOp,{...args,direction:dir}),"icon",this.t("Przesuń","Move")));
  }
  render(){
    const root=this.shadowRoot;
    const focused=root.activeElement;
    const drafts={};
    root.querySelectorAll("input[data-draft]").forEach(e=>drafts[e.dataset.draft]=e.value);
    const focusKey=focused?.dataset?.draft;
    root.replaceChildren();
    const css=this.node("style");
    css.textContent=`
    :host{display:block;color:var(--primary-text-color);font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
    *{box-sizing:border-box} .bar{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 16px;background:var(--app-header-background-color,var(--card-background-color));color:var(--app-header-text-color,var(--primary-text-color))}
    ha-menu-button{flex:none} h1{font-size:21px;font-weight:500;margin:0;flex:1;overflow-wrap:anywhere}
    main{max-width:840px;margin:0 auto;padding:12px 16px 32px}
    button{font:inherit;color:inherit;background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:9px;min-height:44px;padding:7px 12px;cursor:pointer}
    button:focus-visible,input:focus-visible{outline:2px solid var(--primary-color)}
    button.active{background:var(--primary-color);color:var(--text-primary-color,#fff);border-color:transparent}
    .tabs{display:flex;gap:8px;overflow-x:auto;padding:4px 0 12px;align-items:center}
    .tabs button{white-space:nowrap;flex:none}
    .tabwrap{display:flex;align-items:center;gap:4px;flex:none}
    section{background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:14px;padding:12px 16px;margin:12px 0}
    .heading,.item,.add{display:flex;align-items:center;gap:8px}
    h2{font-size:20px;font-weight:600;flex:1;margin:8px 0 12px;overflow-wrap:anywhere}
    .buy h2{color:var(--primary-color)}
    .item{min-height:92.8px;border-top:1px solid var(--divider-color);padding:9.6px 0}
    label{display:flex;align-items:center;gap:22.4px;flex:1;min-width:0;font-size:30.4px;line-height:1.35;overflow-wrap:anywhere;cursor:pointer}
    input[type=checkbox]{width:41.6px;height:41.6px;accent-color:var(--primary-color);flex:none;margin:0}
    .icon{min-width:40px;padding:4px;font-size:19px}
    .danger{color:var(--error-color,#d32f2f)}
    .delete-confirm{position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px}
    .delete-dialog{width:min(100%,420px);background:var(--card-background-color,#fff);color:var(--primary-text-color);border-radius:14px;padding:20px;box-shadow:0 8px 30px rgba(0,0,0,.3)}
    .delete-dialog p{font-size:18px;line-height:1.4;margin:0 0 20px;overflow-wrap:anywhere}
    .delete-actions{display:flex;justify-content:flex-end;gap:8px}
    .name-dialog input[type=text]{width:100%;display:block;margin-bottom:16px}
    .name-dialog button:disabled{opacity:.5;cursor:default}
    .add{margin-top:12px}
    input[type=text]{background:var(--primary-background-color);border:1px solid var(--divider-color);border-radius:8px;color:inherit;font:inherit;font-size:16px;min-height:46px;padding:10px;flex:1;min-width:0}
    .empty{color:var(--secondary-text-color);padding:8px 0;font-size:15px}
    @media(max-width:600px){main{padding:8px 10px 24px}section{padding:10px 12px}label{font-size:32px}.item{min-height:99.2px}.icon{min-width:34px;padding:3px}.bar{padding:8px 10px}.item:has(>button){flex-wrap:wrap}.item:has(>button)>label{flex-basis:100%}}
    .bar-actions{display:flex;align-items:center;justify-content:flex-end;gap:20px;margin-left:auto;flex:0 0 auto}
    .action-group{display:flex;align-items:center;justify-content:flex-end;gap:8px}
    .bar-actions button{white-space:nowrap}
    .language-select{min-height:44px;padding:7px 12px;border-radius:9px;background:var(--card-background-color);color:inherit;border:1px solid var(--divider-color);font:inherit;cursor:pointer}
    .language-select:focus-visible{outline:2px solid var(--primary-color)}
    .bar.editing{flex-wrap:wrap}
    .bar.editing h1{min-width:80px}
    @media(max-width:700px){
      .bar.editing .bar-actions{max-width:100%;flex-wrap:wrap;gap:12px;row-gap:8px}
      .bar-actions .action-group{gap:6px}
      .bar-actions button,.language-select{padding:7px 9px}
    }
    main[data-size="small"] .item{min-height:var(--ha-space-10,40px);padding:4px 0}
    main[data-size="small"] .item label{font-size:var(--ha-font-size-m,14px);gap:12px;font-weight:var(--ha-font-weight-medium,500)}
    main[data-size="small"] .item input[type=checkbox]{width:20px;height:20px}
    main[data-size="medium"] .item{min-height:62px;padding:6px 0}
    main[data-size="medium"] .item label{font-size:19px;gap:15px}
    main[data-size="medium"] .item input[type=checkbox]{width:28px;height:28px}
    @media(max-width:600px){
      main[data-size="small"] .item{min-height:var(--ha-space-10,40px)}
      main[data-size="small"] .item label{font-size:var(--ha-font-size-m,14px)}
      main[data-size="medium"] .item{min-height:66px}
      main[data-size="medium"] .item label{font-size:20px}
    }
    `;root.append(css);
    const bar=this.node("div",undefined,"bar");
    const menu=document.createElement("ha-menu-button");menu.hass=this._hass;menu.narrow=this.narrow;bar.append(menu);
    bar.append(this.node("h1",this.data?.title||"MyLists For HA"));
    if(this.data){
      const actions=this.node("div",undefined,"bar-actions");
      if(this.edit){
        bar.classList.add("editing");
        actions.append(this.selector(this.t("Język","Language"),"language",[["en","English"],["pl","Polski"]]));
        const sizes=this.node("div",undefined,"action-group");
        sizes.setAttribute("role","group");
        sizes.setAttribute("aria-label",this.t("Wielkość listy","List size"));
        for(const [value,title] of [["small",this.t("Mały","Small")],["medium",this.t("Średni","Medium")],["large",this.t("Duży","Large")]]){
          const active=this.prefs.size===value;
          const button=this.button(title,()=>this.setPref("size",value),active?"active":"");
          button.setAttribute("aria-pressed",String(active));sizes.append(button);
        }
        actions.append(sizes);
      }
      const finish=this.node("div",undefined,"action-group");
      if(this.edit&&this._hass.user?.is_admin)finish.append(this.button("✎",()=>this.rename("title",{},this.data.title),"icon",this.t("Nazwa panelu","Panel name")));
      finish.append(this.button(this.edit?this.t("Gotowe","Done"):this.t("Edytuj","Edit"),()=>{this.edit=!this.edit;this.render();},this.edit?"active":""));
      actions.append(finish);bar.append(actions);
    }
    root.append(bar);
    const main=this.node("main");main.dataset.size=this.prefs.size;root.append(main);
    if(!this.data){main.append(this.node("p",this.error||this.t("Ładowanie…","Loading…")));return;}
    const tabs=this.data.tabs;
    if(!tabs.some(t=>t.id===this.active))this.active=tabs[0]?.id;
    const nav=this.node("div",undefined,"tabs");main.append(nav);
    for(const tab of tabs){
      const wrap=this.node("div",undefined,"tabwrap");
      wrap.append(this.button(tab.name,()=>{this.active=tab.id;this.render();},tab.id===this.active?"active":""));
      if(this.edit){
        this.controls(wrap,"rename_tab",{tab:tab.id},tab.name,"move_tab");
        wrap.append(this.button("×",()=>this.remove("delete_tab",{tab:tab.id},tab.name),"icon danger",this.t("Usuń zakładkę","Delete tab")));
      }
      nav.append(wrap);
    }
    if((this.edit||!tabs.length)&&tabs.length<10)nav.append(this.button("+",()=>{
      this.nameDialog(this.t("Nazwa zakładki","Tab name"),"",v=>this.act("add_tab",{name:v,pl:this.pl}));
    },"icon",this.t("Dodaj zakładkę","Add tab")));
    const tab=tabs.find(t=>t.id===this.active);if(!tab)return;
    for(const buy of [true,false]){
      const section=this.node("section",undefined,buy?"buy":"general");
      const heading=this.node("div",undefined,"heading");
      heading.append(this.node("h2",buy?tab.buy:tab.general));
      if(this.edit)this.controls(heading,buy?"buy":"general",{tab:tab.id},buy?tab.buy:tab.general);
      section.append(heading);
      const list=buy?tab.queue.map(id=>tab.items.find(i=>i.id===id)).filter(Boolean):tab.items.filter(i=>!tab.queue.includes(i.id));
      if(!list.length)section.append(this.node("div",this.t("Brak pozycji","No items"),"empty"));
      for(const item of list){
        const row=this.node("div",undefined,"item"), lab=this.node("label");
        const cb=document.createElement("input");cb.type="checkbox";cb.checked=buy;
        cb.onchange=()=>{const desired=cb.checked;cb.checked=buy;this.act("toggle",{tab:tab.id,item:item.id,selected:desired});};
        lab.append(cb,this.node("span",item.name));row.append(lab);
        if(this.edit){
          this.controls(row,"rename",{tab:tab.id,item:item.id},item.name,"move");
          row.append(this.button("×",()=>this.remove("delete",{tab:tab.id,item:item.id},item.name),"icon danger",this.t("Usuń produkt","Delete item")));
        }
        section.append(row);
      }
      const form=this.node("form",undefined,"add"), input=document.createElement("input");
      input.type="text";input.maxLength=120;input.placeholder=this.t("Dodaj pozycję","Add item");input.dataset.draft=tab.id+String(buy);input.value=drafts[input.dataset.draft]||"";
      const add=this.node("button","+","icon");add.type="submit";add.setAttribute("aria-label",input.placeholder);
      form.append(input,add);form.onsubmit=e=>{e.preventDefault();const v=input.value.trim();if(v&&!this.busy){input.value="";this.act("add",{tab:tab.id,name:v,selected:buy});}};section.append(form);main.append(section);
    }
    if(focusKey)root.querySelectorAll("input[data-draft]").forEach(e=>{if(e.dataset.draft===focusKey)e.focus();});
  }
}
if(!customElements.get("mylists-panel"))customElements.define("mylists-panel",MyListsPanel);
