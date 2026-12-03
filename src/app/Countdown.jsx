// 目標日までの残り日数
const GOALS = ["2027-07-01", "2028-07-01"];
function daysLeft(d) {
  const n = new Date(), t0 = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
  const [y, m, dd] = d.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, dd) - t0) / 864e5);
}
export default function Countdown({ dark }) {
  const list = GOALS.map(d => ({ d, n: daysLeft(d) })).filter(x => x.n >= 0);
  if (!list.length) return null;
  return (
    <div className={"cd" + (dark ? " cd-dark" : "")}>
      {list.map(({ d, n }) => {
        const [y, m, dd] = d.split("-").map(Number);
        return <div key={d} className="cd-i"><span className="cd-l">{y}年{m}月{dd}日まで</span><span className="cd-n">あと<b>{n}</b>日</span></div>;
      })}
    </div>
  );
}
