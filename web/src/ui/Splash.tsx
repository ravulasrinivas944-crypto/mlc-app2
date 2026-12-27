/* Real photos of Khammam Fort, Warangal's Kakatiya Kala Thoranam and the Nagarjuna Sagar dam (Nalgonda),
   printed into the pink background (Wikimedia Commons, CC BY-SA / CC BY: credits in Settings > About). */
export const Monuments = () => <div className="monuments" aria-hidden="true"><img src="./brand/monuments.webp" alt="" /></div>;

export const Portrait = () => <div className="portrait"><img src="./brand/leader.webp" alt="" width={156} height={156} /></div>;

/* Launch screen: the leader's portrait on the party pink, then a fade into the app. */
export function Splash({ leaving }: { leaving: boolean }) {
  return (
    <div className={'splash' + (leaving ? ' is-leaving' : '')} role="status" aria-label="Loading MLC Connect">
      <Monuments />
      <div className="splash__center">
        <Portrait />
        <h1 className="splash__title">MLC Connect</h1>
        <p className="splash__sub">Graduates' MLC Constituency</p>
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
