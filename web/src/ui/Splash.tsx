/* Real photos of Khammam Fort, Warangal's Kakatiya Kala Thoranam and the Nagarjuna Sagar dam (Nalgonda),
   tinted to the brand colours (Wikimedia Commons, CC BY-SA / CC BY: credits in Settings > About). */
export function Monuments({ labels = true }: { labels?: boolean }) {
  return (
    <div className="monuments" aria-hidden="true">
      <img src="./brand/monuments.webp" alt="" />
      {labels && <div className="monuments__places"><span>Khammam</span><span>Warangal</span><span>Nalgonda</span></div>}
    </div>
  );
}

/* Launch screen: portrait in an animated gold ring over a moving brand gradient, then a soft fade into the app. */
export function Splash({ leaving }: { leaving: boolean }) {
  return (
    <div className={'splash' + (leaving ? ' is-leaving' : '')} role="status" aria-label="Loading MLC Ward-wise List">
      <div className="splash__mesh" aria-hidden="true" />
      <div className="splash__grain" aria-hidden="true" />
      <Monuments />
      <div className="splash__center">
        <div className="splash__portrait">
          <span className="splash__halo" aria-hidden="true" />
          <span className="splash__ring" aria-hidden="true" />
          <img src="./brand/leader.webp" alt="" width={148} height={148} />
        </div>
        <p className="splash__eyebrow">Graduates' MLC Constituency</p>
        <h1 className="splash__title">MLC Ward-wise List</h1>
        <div className="splash__divider" aria-hidden="true"><i /><b /><i /></div>
        <p className="splash__name">Shri Kancharla Bhupal Reddy</p>
        <p className="splash__role">Ex MLA, Nalgonda</p>
      </div>
      <div className="splash__foot">
        <div className="splash__bar" aria-hidden="true"><i /></div>
        <small>Built by Ravula Srinivas Reddy &amp; Team</small>
      </div>
    </div>
  );
}
