"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search, MessageCircle, CircleDot, Users, Phone, Settings, Plus, Send,
  Paperclip, Smile, MoreVertical, CheckCheck, LogOut, Moon, Sun, X,
  Image as ImageIcon, FileText, Menu, ArrowLeft, UserCircle, LoaderCircle
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type Profile = { id: string; display_name: string; avatar_url?: string | null; about?: string | null; };
type Chat = { id: string; title: string; is_group: boolean; avatar?: string | null; last_message?: string; updated_at?: string; };
type Message = { id: string; chat_id: string; sender_id: string; body: string | null; created_at: string; };

const colors = ["#d8f3dc","#dbeafe","#fce7f3","#fef3c7","#ede9fe","#cffafe"];
const initials = (s:string) => s.split(" ").map(x=>x[0]).slice(0,2).join("").toUpperCase();

export default function ChatApp() {
  const [session,setSession] = useState<any>(null);
  const [profile,setProfile] = useState<Profile|null>(null);
  const [chats,setChats] = useState<Chat[]>([]);
  const [active,setActive] = useState<Chat|null>(null);
  const [messages,setMessages] = useState<Message[]>([]);
  const [people,setPeople] = useState<Profile[]>([]);
  const [tab,setTab] = useState("Chats");
  const [query,setQuery] = useState("");
  const [draft,setDraft] = useState("");
  const [authMode,setAuthMode] = useState<"login"|"signup">("signup");
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [name,setName] = useState("");
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const [dark,setDark] = useState(false);
  const [mobileChat,setMobileChat] = useState(false);
  const [newChatOpen,setNewChatOpen] = useState(false);
  const [menuOpen,setMenuOpen] = useState(false);
  const [fileBusy,setFileBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({data}) => setSession(data.session));
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event,s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user || !supabase) { setProfile(null); return; }
    const u = session.user;
    const load = async () => {
      const {data} = await supabase!.from("profiles").select("*").eq("id",u.id).maybeSingle();
      if (data) setProfile(data);
      else {
        const p = {id:u.id, display_name:u.user_metadata?.display_name || u.email?.split("@")[0] || "New user"};
        const {data:created} = await supabase!.from("profiles").upsert(p).select().single();
        if (created) setProfile(created);
      }
    };
    load();
  }, [session]);

  useEffect(() => {
    if (!profile || !supabase) return;
    loadChats();
    supabase.from("profiles").select("id,display_name,avatar_url,about").neq("id",profile.id).then(({data}) => setPeople(data || []));
    const channel = supabase.channel("chat-list-"+profile.id)
      .on("postgres_changes",{event:"*",schema:"public",table:"chat_members",filter:`user_id=eq.${profile.id}`},()=>loadChats())
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages"},()=>loadChats())
      .subscribe();
    return () => { supabase?.removeChannel(channel); };
  }, [profile]);

  async function loadChats() {
    if (!supabase || !profile) return;
    const {data:members} = await supabase.from("chat_members").select("chat_id").eq("user_id",profile.id);
    const ids = (members || []).map(x=>x.chat_id);
    if (!ids.length) { setChats([]); return; }
    const {data:rows} = await supabase.from("chats").select("*").in("id",ids).order("updated_at",{ascending:false});
    const list:Chat[] = [];
    for (const c of rows || []) {
      const {data:cm} = await supabase.from("chat_members").select("user_id").eq("chat_id",c.id);
      const other = (cm || []).find(x=>x.user_id !== profile.id);
      let title = c.name || "Group conversation";
      if (!c.is_group && other) {
        const {data:p} = await supabase.from("profiles").select("display_name").eq("id",other.user_id).maybeSingle();
        title = p?.display_name || "Conversation";
      }
      const {data:last} = await supabase.from("messages").select("body").eq("chat_id",c.id).order("created_at",{ascending:false}).limit(1).maybeSingle();
      list.push({...c,title,last_message:last?.body || "Start a conversation"});
    }
    setChats(list);
    if (active) setActive(list.find(x=>x.id===active.id) || null);
  }

  useEffect(() => {
    if (!active || !supabase) { setMessages([]); return; }
    let alive = true;
    supabase.from("messages").select("*").eq("chat_id",active.id).order("created_at",{ascending:true}).limit(200)
      .then(({data}) => { if (alive) setMessages(data || []); });
    const channel = supabase.channel("messages-"+active.id)
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:`chat_id=eq.${active.id}`},payload=>{
        setMessages(prev => prev.some(m=>m.id===payload.new.id) ? prev : [...prev,payload.new as Message]);
      }).subscribe();
    return () => { alive=false; supabase?.removeChannel(channel); };
  }, [active?.id]);

  useEffect(()=>{endRef.current?.scrollIntoView({behavior:"smooth"});},[messages]);

  async function authenticate(e:React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true); setNotice("");
    try {
      if (authMode==="signup") {
        const {data,error} = await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin,data:{display_name:name}}});
        if (error) throw error;
        if (!data.session) setNotice("Check your email to confirm your account, then sign in.");
        else setNotice("Account created.");
      } else {
        const {error} = await supabase.auth.signInWithPassword({email,password});
        if (error) throw error;
      }
    } catch(err:any) { setNotice(err.message || "Authentication failed."); }
    finally { setBusy(false); }
  }

  async function sendMessage(e?:React.FormEvent) {
    e?.preventDefault();
    const body=draft.trim();
    if (!body || !active || !profile || !supabase) return;
    setDraft("");
    const {error} = await supabase.from("messages").insert({chat_id:active.id,sender_id:profile.id,body});
    if (error) { setDraft(body); setNotice(error.message); }
    else await supabase.from("chats").update({updated_at:new Date().toISOString()}).eq("id",active.id);
  }

  async function startChat(person:Profile) {
    if (!profile || !supabase) return;
    setBusy(true);
    try {
      const {data:mine} = await supabase.from("chat_members").select("chat_id").eq("user_id",profile.id);
      let found: string|null = null;
      for (const row of mine || []) {
        const {data:other} = await supabase.from("chat_members").select("user_id").eq("chat_id",row.chat_id).eq("user_id",person.id).maybeSingle();
        if (other) {
          const {data:c} = await supabase.from("chats").select("id,is_group").eq("id",row.chat_id).eq("is_group",false).maybeSingle();
          if (c) { found=c.id; break; }
        }
      }
      if (!found) {
        const {data:c,error} = await supabase.from("chats").insert({is_group:false,created_by:profile.id}).select().single();
        if (error) throw error;
        const {error:memberError} = await supabase.from("chat_members").insert([{chat_id:c.id,user_id:profile.id},{chat_id:c.id,user_id:person.id}]);
        if (memberError) throw memberError;
        found=c.id;
      }
      if (!found) throw new Error("Could not find or create conversation.");
      const chat:Chat={id:found,title:person.display_name,is_group:false};
      setActive(chat); setMobileChat(true); setNewChatOpen(false); await loadChats();
    } catch(err:any) { setNotice(err.message || "Could not start conversation."); }
    finally { setBusy(false); }
  }

  async function createGroup() {
    const title=window.prompt("Enter a group name");
    if (!title?.trim() || !profile || !supabase) return;
    const chosen=window.prompt("Enter member email addresses separated by commas (they must already have accounts)");
    const emails=(chosen || "").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
    setBusy(true);
    try {
      const {data:c,error}=await supabase.from("chats").insert({name:title.trim(),is_group:true,created_by:profile.id}).select().single();
      if(error) throw error;
      const ids=[profile.id];
      for(const em of emails) {
        const {data:u}=await supabase.from("profiles").select("id").eq("id",(await supabase.from("profiles").select("id").eq("display_name",em).maybeSingle()).data?.id || "").maybeSingle();
        if(u?.id) ids.push(u.id);
      }
      const {error:me}=await supabase.from("chat_members").insert([...new Set(ids)].map(user_id=>({chat_id:c.id,user_id})));
      if(me) throw me;
      setActive({id:c.id,title:title.trim(),is_group:true}); setMobileChat(true); await loadChats();
    } catch(err:any) { setNotice(err.message || "Group creation failed."); }
    finally { setBusy(false); }
  }

  async function uploadFile(file:File) {
    if(!supabase || !active || !profile) return;
    setFileBusy(true);
    try {
      const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
      const path=`${profile.id}/${Date.now()}-${safe}`;
      const {error:upErr}=await supabase.storage.from("chat-files").upload(path,file,{upsert:false});
      if(upErr) throw upErr;
      const {data}=supabase.storage.from("chat-files").getPublicUrl(path);
      const body=`${file.type.startsWith("image/") ? "🖼️ Image" : "📎 File"}: ${file.name}\n${data.publicUrl}`;
      const {error}=await supabase.from("messages").insert({chat_id:active.id,sender_id:profile.id,body});
      if(error) throw error;
    } catch(err:any) { setNotice(err.message || "Upload failed."); }
    finally { setFileBusy(false); }
  }

  const filtered=useMemo(()=>chats.filter(c=>c.title.toLowerCase().includes(query.toLowerCase())),[chats,query]);
  if (!supabase) return <div className="setup"><div className="setup-card"><div className="brand-mark">C</div><h1>CYBER LINK</h1><p>Connect without limits.</p><h2>Connect your Supabase project</h2><ol><li>Create a Supabase project.</li><li>Copy <b>.env.example</b> to <b>.env.local</b>.</li><li>Enter your project URL and anon key.</li><li>Run the SQL in <b>supabase/schema.sql</b>.</li><li>Create a public storage bucket named <b>chat-files</b>.</li></ol><p className="muted">The app will show the sign-in screen once the environment variables are configured.</p></div></div>;
  if (!session) return <div className="auth-screen"><form className="auth-card" onSubmit={authenticate}><div className="brand-mark">C</div><h1>CYBER LINK</h1><p className="muted">Your conversations. Your community.</p><div className="auth-tabs"><button type="button" className={authMode==="signup"?"selected":""} onClick={()=>setAuthMode("signup")}>Create account</button><button type="button" className={authMode==="login"?"selected":""} onClick={()=>setAuthMode("login")}>Sign in</button></div>{authMode==="signup"&&<label>Display name<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/></label>}<label>Email address<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input required minLength={6} type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters"/></label><button className="primary full" disabled={busy}>{busy?<LoaderCircle className="spin" size={18}/>:authMode==="signup"?"Create account":"Sign in"}</button>{notice&&<p className="notice">{notice}</p>}<small>By continuing, you agree to use CYBER LINK respectfully and safely.</small></form></div>;

  return <main className={dark?"app dark":"app"}>
    <aside className={`sidebar ${mobileChat?"hide-mobile":""}`}>
      <header className="side-header"><div className="brand"><div className="brand-mark small">C</div><span>CYBER <b>LINK</b></span></div><div className="header-actions"><button title="New chat" onClick={()=>setNewChatOpen(true)}><Plus/></button><button title="Create group" onClick={createGroup}><Users/></button><button title="More" onClick={()=>setMenuOpen(!menuOpen)}><MoreVertical/></button></div></header>
      {menuOpen&&<div className="dropdown"><button onClick={()=>setDark(!dark)}>{dark?<Sun size={16}/>:<Moon size={16}/>} Toggle theme</button><button onClick={()=>supabase?.auth.signOut()}><LogOut size={16}/> Sign out</button></div>}
      <div className="search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search or start a new chat"/></div>
      <nav className="tabs">{[["Chats",MessageCircle],["Updates",CircleDot],["Communities",Users],["Calls",Phone]].map(([label,Icon]:any)=><button key={label} className={tab===label?"active":""} onClick={()=>setTab(label)}><Icon size={18}/><span>{label}</span></button>)}</nav>
      {tab==="Chats"?<div className="chat-list">{filtered.map((c,i)=><button key={c.id} className={`chat-row ${active?.id===c.id?"chosen":""}`} onClick={()=>{setActive(c);setMobileChat(true);}}><div className="avatar" style={{background:colors[i%colors.length]}}>{initials(c.title)}</div><div className="chat-info"><div className="chat-top"><b>{c.title}</b><time>{c.updated_at?new Date(c.updated_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):""}</time></div><p>{c.last_message}</p></div></button>)}{filtered.length===0&&<div className="empty-list">No conversations yet.<br/>Start a new chat to connect.</div>}</div>:<div className="placeholder-tab"><div className="placeholder-icon">{tab==="Calls"?<Phone/>:tab==="Updates"?<CircleDot/>:<Users/>}</div><h3>{tab}</h3><p>{tab==="Calls"?"Voice and video calling can be added after configuring a WebRTC calling service.":tab==="Updates"?"Status publishing is planned for the next module.":"Create group chats to bring people together."}</p>{tab==="Communities"&&<button className="primary" onClick={createGroup}>Create a group</button>}</div>}
      <footer className="profile-bar"><div className="avatar me">{initials(profile?.display_name||"Me")}</div><div><b>{profile?.display_name}</b><small>Available</small></div><button title="Sign out" onClick={()=>supabase?.auth.signOut()}><LogOut size={18}/></button></footer>
    </aside>
    <section className={`conversation ${!mobileChat?"hide-mobile":""}`}>
      {active?<><header className="conversation-header"><button className="back-mobile" onClick={()=>setMobileChat(false)}><ArrowLeft/></button><div className="avatar">{initials(active.title)}</div><div className="conversation-title"><b>{active.title}</b><small>{active.is_group?"Group conversation":"Conversation"}</small></div><div className="header-actions"><button title="Search messages" onClick={()=>setNotice("Use the search box to find conversations.")}><Search/></button><button title="More options" onClick={()=>setNotice("More conversation tools are coming in a future update.")}><MoreVertical/></button></div></header>
      <div className="messages-area"><div className="secure-note">🔒 Messages are stored in your CYBER LINK workspace.</div>{messages.map((m,i)=>{const mine=m.sender_id===profile?.id;return <div key={m.id} className={`message-line ${mine?"mine":""}`}><div className="bubble">{m.body?.split("\n").map((line,j)=><span key={j}>{line}{j<(m.body?.split("\n").length||0)-1&&<br/>}</span>)}<div className="message-meta"><time>{new Date(m.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</time>{mine&&<CheckCheck size={14}/>}</div></div></div>;})}<div ref={endRef}/></div>
      <form className="composer" onSubmit={sendMessage}><button type="button" title="Attach file" onClick={()=>fileRef.current?.click()} disabled={fileBusy}><Paperclip/></button><input ref={fileRef} type="file" hidden onChange={e=>{const f=e.target.files?.[0];if(f)uploadFile(f);e.currentTarget.value="";}}/><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Type a message" aria-label="Message"/><button type="button" title="Emoji" onClick={()=>setDraft(d=>d+"🙂")}><Smile/></button><button className="send" type="submit" disabled={!draft.trim()}><Send size={19}/></button></form></>:<div className="welcome"><div className="welcome-art"><div className="welcome-logo">C</div><MessageCircle size={48}/></div><h1>Welcome to CYBER LINK</h1><p>Send messages, share files and stay connected.</p><div className="welcome-tip">Select a conversation or start a new chat.</div><button className="primary" onClick={()=>setNewChatOpen(true)}><Plus size={18}/> Start a conversation</button><small>End-to-end encryption is not enabled in this starter version.</small></div>}
    </section>
    {newChatOpen&&<div className="modal-backdrop" onClick={()=>setNewChatOpen(false)}><div className="new-chat-modal" onClick={e=>e.stopPropagation()}><header><h2>New conversation</h2><button onClick={()=>setNewChatOpen(false)}><X/></button></header><p className="muted">Choose a CYBER LINK member to message.</p>{people.map((p,i)=><button className="person-row" key={p.id} onClick={()=>startChat(p)}><div className="avatar" style={{background:colors[i%colors.length]}}>{initials(p.display_name)}</div><div><b>{p.display_name}</b><small>{p.about||"Available on CYBER LINK"}</small></div></button>)}{people.length===0&&<p className="empty-list">No other members have registered yet.</p>}</div></div>}
    {notice&&<div className="toast" onClick={()=>setNotice("")}>{notice}<button><X size={14}/></button></div>}
  </main>;
}