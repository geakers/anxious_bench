// Units, themes and essay prompts. Source: notes/course_note_sheet.md.
// Units 1, 2 and 11 have no "Takeaways" line in the sheet; their takeaways
// are taken from the unit's own intro/summary lines instead.
// span: the unit's core era [start, end], used to shade the timeline. Units overlap
// in time, so these are chosen by hand rather than computed from events.

export const units = [
  { id: 1, title: "The Reformation", dates: "Aug 20", span: [1517, 1564], takeaways: [
    "The Reformation was a fight over authority: church vs. individual, tradition vs. Bible.",
    "Reformers ranged from conservative (keep most of Catholicism) to radical (start over).",
    "Lutherans: \"Don't worship the law!\" · Reformed: \"Don't worship false idols!\" · Anabaptists: \"Don't worship the world!\"",
  ] },
  { id: 2, title: "English colonies, Puritans and dissenters", dates: "Aug 25–27", span: [1607, 1700], takeaways: [
    "The Puritans wanted to finish the Reformation inside the Church of England.",
    "Their colony allowed free conversion but no religious freedom, and punished dissenters who pushed Christianity's paradoxes too far.",
    "Heretics = people who put personal experience over church authority (Williams, Hutchinson, the Quakers).",
  ] },
  { id: 3, title: "The First Great Awakening", dates: "Sept 1", span: [1720, 1784], takeaways: [
    "The Great Awakening was the hinge between Anglicanism/Puritanism and American evangelicalism.",
    "Its leaders kept traditional theology but stressed the born-again experience.",
    "No straight line from the Awakening to the Revolution, but it changed religion for ordinary people.",
  ] },
  { id: 4, title: "Religion, rebellions, constitutions", dates: "Sept 3", span: [1759, 1841], takeaways: [
    "The founders saw a role for Christianity but would disagree with modern versions.",
    "Evangelicals and deists both backed separation, for practical and principled reasons.",
    "Disestablishment was slower in Canada: economic dependence on Britain made Protestants cautious.",
    "Canada stayed out of the Revolution, so its reformers were moderate.",
    "Religion fueled the American Revolution and helped keep Canada stable.",
  ] },
  { id: 5, title: "The Second Great Awakening", dates: "Sept 8", span: [1784, 1850], takeaways: [
    "Revivals expanded through circuit riders and new movements; slower in Canada.",
    "Theology shifted from predestination (\"Sinners in the Hands of an Angry God\") to free will and perfection.",
    "African Protestantism and Black churches rose as spaces of freedom before emancipation.",
    "Lay people and women gained influence, and social reform institutions followed.",
  ] },
  { id: 6, title: "Mormons and apocalyptic faiths", dates: "Sept 10–17", span: [1820, 1910], takeaways: [
    "Christianity began as an apocalyptic movement; believers keep asking why Christ hasn't returned and what to do meanwhile.",
    "Failed apocalyptic movements tried too hard to resolve Christianity's paradoxes.",
  ] },
  { id: 7, title: "Civil War and civil religion", dates: "Sept 22–24", span: [1844, 1890], takeaways: [
    "Both critics and defenders of slavery used scripture and still felt God was on their side afterward.",
    "Religion and national identity merged into civil religion.",
    "Canada's Native/French/English tensions produced rebellion but not war, settled by political compromise.",
    "Native peoples built their own blends of belief and practice.",
  ] },
  { id: 8, title: "Catholics and anti-Catholicism", dates: "Sept 29", span: [1840, 1924], takeaways: [
    "Religion, culture and ethnicity can't be separated.",
    "US and Canadian Protestant-Catholic conflict had the same roots.",
    "Both countries saw violence.",
    "In the US the Protestant majority imposed its will; in Canada, Protestant-Catholic and political tensions forced compromise.",
  ] },
  { id: 9, title: "Modernity: heterodoxies, Social Gospel, fundamentalism, Pentecostalism", dates: "Oct 1–20", span: [1848, 1934], takeaways: [
    "Rationalist and mystical traditions both gained steam in a changing world.",
    "Tensions with dissenters grew.",
    "Fundamentalists withdrew into militant subcultures (1900–1930).",
    "Pentecostalism was anti-modern in message but modern in method (radio, media).",
  ] },
  { id: 10, title: "Depression, world war, Holocaust", dates: null, span: [1919, 1950], takeaways: [
    "Antisemitism is ancient, rooted in Christianity's founding story and in economics.",
    "The Holocaust was a unique crisis for Jews and for all faiths.",
    "Theodicy (why God allows evil) is a problem every religion faces.",
  ] },
  { id: 11, title: "Postwar: civil rights, Vatican II, Quebec, secularization, Christian Right", dates: null, span: [1945, 1979], takeaways: [
    "After 1945, religion drove civil rights; the movement worked like a religious revival.",
    "Catholicism modernized (Vatican II) and Quebec secularized almost overnight (Quiet Revolution).",
    "Conservative Protestants were radicalized after the civil rights era and organized into the Christian Right.",
  ] },
];

export const themes = [
  { id: "authority", title: "Authority: individual experience vs. institution" },
  { id: "revivals", title: "Revivals democratize religion" },
  { id: "rebellion", title: "Rebellion: revolution vs. evolution" },
  { id: "church-state", title: "Church and state" },
  { id: "prot-cath", title: "Protestant vs. Catholic" },
  { id: "race", title: "Race and religion" },
  { id: "end-times", title: "End times and new religions" },
  { id: "modernity", title: "Modernity: science and scripture" },
  { id: "social-action", title: "Social action" },
  { id: "theodicy", title: "Evil and suffering (theodicy)" },
];

export const essay_prompts = [
  "Compare and contrast 3 revivals, rebellions and/or religious controversies in North American religious history. What ideas and anxieties did the people involved share? What divided them? Why were they so important?",
];

export const thesis_formula =
  "[Episode A], [B] and [C] all reflect [shared anxiety: authority / purity / end times / national identity], but they split over [the dividing issue]. They mattered because [the lasting effect on North American religion].";

export const us_canada_contrasts = [
  "Revolution vs. evolution",
  "Disestablishment vs. continued state support",
  "A Protestant majority imposing its will vs. forced Protestant-Catholic compromise",
  "The Social Gospel as outside protest vs. mainstream policy",
  "Gradual US secularization vs. Quebec's sudden one",
];
