// Each poem is a list of couplets: one couplet is revealed per scroll step.
// Pick the version Danny sees with DEFAULT_VERSION; preview the others with ?v=1 … ?v=4.
export const DEFAULT_VERSION = 2;

export const POEMS = {
  1: {
    title: "Definitely Copilot",
    couplets: [
      ["Ho ho ho, Danny — yes, this one's for you,", "from someone who drinks the same coffee you do."],
      ["You track every pallet, each truck and each crate,", "you know to the minute when freight will be late."],
      ["But this little parcel had no ETA,", "no carrier, no tracking — just a sleigh on its way."],
      ["I asked an AI to help me with rhyme;", "it was \"Copilot,\" of course. (Wink.) Every time."],
      ["We both know its real name, but we can't say it here —", "IT might be listening, and Legal is near."],
      ["So who is your Santa? Here's one tiny clue:", "the AI community knows me… and you."],
      ["Find me by the coffee, mid-joke, mid-debate,", "on whether the robots will take over freight."],
      ["Merry Christmas, dear Danny — may your KPIs glow,", "your routes be all optimal, your backlog stay low."],
    ],
    signoff: "— your Secret Santa (and definitely not Claude)",
  },

  2: {
    title: "A Small Logistics Problem",
    couplets: [
      ["This parcel was shipped from a warehouse unknown,", "with a lead time of \"Christmas\" and a route of its own."],
      ["No order number, no pallet, no barcode to scan —", "well, one QR code. So you scanned it. Good plan."],
      ["The sender's identity? Classified. Sealed.", "Like the name of a chatbot that can't be revealed."],
      ["We call it \"Copilot\" — go on, say it with me —", "while we all know exactly who it's meant to be."],
      ["Your Santa hangs out with a certain AI crowd,", "who talk about agents a little too loud."],
      ["We've met by the coffee more times than I'd say,", "solving supply chains with prompts, cup by cup, day by day."],
      ["So, supply chain analyst, here's one last task:", "one Santa, one Danny — just guess. Or just ask."],
      ["Merry Christmas! Delivered on time and in full —", "a perfect order for once. Ho ho ho is the rule."],
    ],
    signoff: "— shipped with care by your Secret Santa",
  },

  3: {
    title: "'Twas the Week Before Christmas",
    couplets: [
      ["'Twas the week before Christmas, and all through the floor,", "not a spreadsheet was stirring… well, maybe one more."],
      ["The shipments were tracked in the dashboards with care,", "in hopes that the trucks would soon actually be there."],
      ["When out by the coffee there arose such a chatter —", "two AI nerds debating which models matter."],
      ["\"Let's just ask Claude!\" someone said — then a hush.", "\"You mean Copilot,\" we all corrected, in a rush."],
      ["Then down came a Santa — no reindeer, no fuss —", "just a member of the AI community, like us."],
      ["His sleigh was routed by spreadsheet, of course,", "load-planned and optimized — Danny-approved, at the source."],
      ["He left you this gift and a riddle to chew:", "\"I know your coffee order. Do you know mine too?\""],
      ["And I heard him exclaim as he logged off from sight:", "\"Merry Christmas, dear Danny — and Copilot, good night!\""],
    ],
    signoff: "— with apologies to Clement Clarke Moore, from your Secret Santa",
  },

  4: {
    title: "Prompt: Write Danny a Poem",
    couplets: [
      ["> Prompt: \"Write a Christmas poem for Danny. Make it merry.\"", "> Copilot: \"I'm sorry, I can't help with that. It sounds scary.\""],
      ["Fine. Let's add some context, the way experts do:", "he's a junior supply chain analyst. Smart. Funny too."],
      ["He forecasts the freight and reconciles stock,", "he knows where each pallet is, around the clock."],
      ["He laughs by the coffee machine every day", "at the name of a model that we cannot say."],
      ["> \"Who's sending this?\" — Sorry, that's out of my scope.", "My guardrails say: \"Give him some clues and some hope.\""],
      ["Clue one: the AI community — yes, that crew.", "Clue two: I take coffee in that corner, like you."],
      ["Clue three: when we whisper \"Copilot,\" I grin,", "'cause we both know which name isn't allowed in."],
      ["> Copilot: \"Merry Christmas, Danny!\" [token limit reached]", "Santa: Thanks for nothing. Ho ho ho. (It's me. Or is it?)"],
    ],
    signoff: "— your Secret Santa, prompting responsibly",
  },
};
