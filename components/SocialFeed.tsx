"use client";

import { useEffect, useState } from "react";
import {
  Home, Search, Users, MessageCircle, Bell,
  Plus, Heart, MessageSquare, Share2, LogOut,
  LoaderCircle, Send, ArrowLeft
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type Post = {
  id: string;
  author_id: string;
  content: string;
  created_at: string;
};

type Profile = {
  id: string;
  display_name: string;
  avatar_url?: string;
};

export default function SocialFeed() {
  const [user,setUser] = useState<any>(null);
  const [profile,setProfile] = useState<Profile|null>(null);
  const [posts,setPosts] = useState<Post[]>([]);
  const [profiles,setProfiles] = useState<Record<string,Profile>>({});
  const [likes,setLikes] = useState<Record<string,string[]>>({});
  const [comments,setComments] = useState<Record<string,any[]>>({});
  const [draft,setDraft] = useState("");
  const [commentDraft,setCommentDraft] = useState<Record<string,string>>({});
  const [openComments,setOpenComments] = useState<string|null>(null);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({data}) => {
      setUser(data.session?.user || null);
    });

    const {data:{subscription}} =
      supabase.auth.onAuthStateChange((_event,session) => {
        setUser(session?.user || null);
      });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user || !supabase) return;

    async function initialize() {
      const {data:p} = await supabase!
        .from("profiles")
        .select("*")
        .eq("id",user.id)
        .maybeSingle();

      setProfile(p);

      await loadPosts();
    }

    initialize();
  }, [user]);

  async function loadPosts() {
    if (!supabase) return;

    setLoading(true);

    try {
      const {data,error} = await supabase
        .from("posts")
        .select("*")
        .order("created_at",{ascending:false})
        .limit(50);

      if (error) throw error;

      const postList = data || [];
      setPosts(postList);

      const ids = [...new Set(postList.map(p => p.author_id))];

      if (!ids.length) {
        setProfiles({});
        setLikes({});
        setLoading(false);
        return;
      }

      const [people,liked,remarks] = await Promise.all([
        supabase.from("profiles")
          .select("id,display_name,avatar_url")
          .in("id",ids),

        supabase.from("post_likes")
          .select("post_id,user_id")
          .in("post_id",postList.map(p=>p.id)),

        supabase.from("post_comments")
          .select("*")
          .in("post_id",postList.map(p=>p.id))
          .order("created_at",{ascending:true})
      ]);

      const map:Record<string,Profile> = {};
      (people.data || []).forEach(p => map[p.id]=p);
      setProfiles(map);

      const likeMap:Record<string,string[]> = {};
      (liked.data || []).forEach(l => {
        if (!likeMap[l.post_id]) likeMap[l.post_id]=[];
        likeMap[l.post_id].push(l.user_id);
      });
      setLikes(likeMap);

      const commentMap:Record<string,any[]> = {};
      (remarks.data || []).forEach(c => {
        if (!commentMap[c.post_id]) commentMap[c.post_id]=[];
        commentMap[c.post_id].push(c);
      });
      setComments(commentMap);

    } catch(err:any) {
      setNotice(err.message || "Could not load posts.");
    }

    setLoading(false);
  }

  async function createPost(e:React.FormEvent) {
    e.preventDefault();

    if (!supabase || !user || !draft.trim()) return;

    setBusy(true);

    const {error} = await supabase.from("posts").insert({
      author_id:user.id,
      content:draft.trim()
    });

    if (error) {
      setNotice(error.message);
    } else {
      setDraft("");
      await loadPosts();
    }

    setBusy(false);
  }

  async function toggleLike(postId:string) {
    if (!supabase || !user) return;

    const existing = likes[postId]?.includes(user.id);

    if (existing) {
      const {error} = await supabase
        .from("post_likes")
        .delete()
        .eq("post_id",postId)
        .eq("user_id",user.id);

      if (error) setNotice(error.message);
    } else {
      const {error} = await supabase
        .from("post_likes")
        .insert({post_id:postId,user_id:user.id});

      if (error) setNotice(error.message);
    }

    await loadPosts();
  }

  async function addComment(postId:string) {
    if (!supabase || !user) return;

    const content = commentDraft[postId]?.trim();
    if (!content) return;

    const {error} = await supabase.from("post_comments").insert({
      post_id:postId,
      user_id:user.id,
      content
    });

    if (error) {
      setNotice(error.message);
    } else {
      setCommentDraft(prev=>({...prev,[postId]:""}));
      await loadPosts();
    }
  }

  function sharePost(postId:string) {
    const url = `${window.location.origin}/social`;

    if (navigator.share) {
      navigator.share({
        title:"CYBERLINK",
        text:"Check out this post on CYBERLINK!",
        url
      }).catch(()=>{});
    } else {
      navigator.clipboard.writeText(url)
        .then(()=>setNotice("Link copied."));
    }
  }

  if (!supabase) {
    return <div className="social-center">Configure Supabase first.</div>;
  }

  if (!user) {
    return (
      <div className="social-center">
        <h2>Welcome to CYBERLINK</h2>
        <p>Sign in to access your social community.</p>
        <a href="/">Go to Sign In</a>
      </div>
    );
  }

  const initials = (name:string) =>
    name.split(" ").map(x=>x[0]).slice(0,2).join("").toUpperCase();

  return (
    <main className="social-app">

      <header className="social-header">
        <a href="/social" className="social-brand">
          <span className="social-logo">C</span>
          CYBERLINK
        </a>

        <div className="social-search">
          <Search size={18}/>
          <input placeholder="Search CYBERLINK"/>
        </div>

        <div className="social-header-actions">
          <a href="/" title="Messages"><MessageCircle/></a>
          <button title="Notifications"><Bell/></button>
          <button title="Sign out" onClick={()=>supabase?.auth.signOut()}>
            <LogOut/>
          </button>
        </div>
      </header>

      <div className="social-layout">

        <aside className="social-sidebar">
          <a href="/social" className="selected">
            <Home/> Home
          </a>
          <button onClick={()=>setNotice("Friends section coming next.")}>
            <Users/> Friends
          </button>
          <a href="/">
            <MessageCircle/> Messages
          </a>
          <button onClick={()=>setNotice("Notifications coming next.")}>
            <Bell/> Notifications
          </button>

          <div className="social-account">
            <div className="social-avatar">
              {initials(profile?.display_name || "Me")}
            </div>
            <div>
              <b>{profile?.display_name || "Member"}</b>
              <small>CYBERLINK member</small>
            </div>
          </div>
        </aside>

        <section className="social-feed">

          <div className="feed-heading">
            <h1>Home Feed</h1>
            <p>See what's happening in your community.</p>
          </div>

          <form className="create-post" onSubmit={createPost}>
            <div className="create-post-top">
              <div className="social-avatar">
                {initials(profile?.display_name || "Me")}
              </div>
              <textarea
                value={draft}
                onChange={e=>setDraft(e.target.value)}
                placeholder="What's happening in your world?"
                rows={3}
              />
            </div>

            <div className="create-post-bottom">
              <span>Share your thoughts with CYBERLINK.</span>
              <button disabled={busy || !draft.trim()}>
                {busy ? <LoaderCircle className="spin"/> : <Plus/>}
                Publish
              </button>
            </div>
          </form>

          <div className="feed-title">
            <h2>Recent Posts</h2>
            <button onClick={loadPosts}>Refresh</button>
          </div>

          {loading ? (
            <div className="social-center">
              <LoaderCircle className="spin"/>
              <p>Loading your feed...</p>
            </div>
          ) : posts.length===0 ? (
            <div className="empty-feed">
              <MessageCircle size={42}/>
              <h3>Your feed is waiting!</h3>
              <p>Be the first to publish something.</p>
            </div>
          ) : posts.map(post => {
            const author = profiles[post.author_id];
            const mine = likes[post.id]?.includes(user.id);

            return (
              <article className="social-post" key={post.id}>

                <div className="post-author">
                  <div className="social-avatar">
                    {initials(author?.display_name || "User")}
                  </div>

                  <div>
                    <b>{author?.display_name || "CYBERLINK Member"}</b>
                    <small>
                      {new Date(post.created_at).toLocaleString()}
                    </small>
                  </div>
                </div>

                <p className="post-content">{post.content}</p>

                <div className="post-stats">
                  <span>{likes[post.id]?.length || 0} likes</span>
                  <span>{comments[post.id]?.length || 0} comments</span>
                </div>

                <div className="post-actions">
                  <button
                    className={mine?"liked":""}
                    onClick={()=>toggleLike(post.id)}
                  >
                    <Heart size={19}/>
                    {mine?"Liked":"Like"}
                  </button>

                  <button onClick={()=>setOpenComments(
                    openComments===post.id?null:post.id
                  )}>
                    <MessageSquare size={19}/> Comment
                  </button>

                  <button onClick={()=>sharePost(post.id)}>
                    <Share2 size={19}/> Share
                  </button>
                </div>

                {openComments===post.id && (
                  <div className="post-comments">
                    {(comments[post.id] || []).map(c=>(
                      <div className="comment" key={c.id}>
                        <b>
                          {c.user_id===user.id
                            ? profile?.display_name
                            : "CYBERLINK Member"}
                        </b>
                        <p>{c.content}</p>
                      </div>
                    ))}

                    <form onSubmit={e=>{
                      e.preventDefault();
                      addComment(post.id);
                    }}>
                      <input
                        value={commentDraft[post.id] || ""}
                        onChange={e=>setCommentDraft(prev=>({
                          ...prev,[post.id]:e.target.value
                        }))}
                        placeholder="Write a comment..."
                      />
                      <button disabled={!commentDraft[post.id]?.trim()}>
                        <Send size={18}/>
                      </button>
                    </form>
                  </div>
                )}

              </article>
            );
          })}

        </section>

        <aside className="social-right">
          <div className="right-card">
            <h3>Welcome to CYBERLINK</h3>
            <p>Your community. Your conversations. Your world.</p>
          </div>

          <div className="right-card">
            <h3>Quick Links</h3>
            <a href="/">Open Messages</a>
            <a href="/social">Home Feed</a>
          </div>
        </aside>

      </div>

      <nav className="social-bottom">
        <a href="/social"><Home/></a>
        <button onClick={()=>setNotice("Friends coming next.")}><Users/></button>
        <a href="/"><MessageCircle/></a>
        <button onClick={()=>setNotice("Notifications coming next.")}><Bell/></button>
      </nav>

      {notice && (
        <div className="social-notice" onClick={()=>setNotice("")}>
          {notice} ×
        </div>
      )}

    </main>
  );
}
