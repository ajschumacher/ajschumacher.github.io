# The hot hand reality

If you flip a coin three times and then estimate the probability of
getting heads following heads, the expected value of that estimate is
only 42%, not 50%. The [gambler's fallacy][] is still a fallacy, but
successes and failures aren't evenly distributed. Missing this led
[Tversky][] to incorrectly call the hot hand in basketball a fallacy.
In fact, some players do shoot better ([as much as +9%][]) when
they're “hot.”

[gambler's fallacy]: https://en.wikipedia.org/wiki/Gambler%27s_fallacy
[Tversky]: https://www.sciencedirect.com/science/article/abs/pii/0010028585900106 "The hot hand in basketball: On the misperception of random sequences"
[as much as +9%]: https://papers.ssrn.com/sol3/papers.cfm?abstract_id=2450479 "A Cold Shower for the Hot Hand Fallacy: Robust Evidence that Belief in the Hot Hand is Justified (see page 18)"


Here's an example of the kind of distribution issue at play here: Say
50% of people are rural and vote no, while 50% are urban and vote yes.
If cities are just 10% of the land and you sample a small area, then
90% of the time you'll find 0% of people vote yes, and 10% of the time
you'll find 100% of people vote yes. The expected value of your
estimator is 10%, even though 50% of people in the land vote yes.


This kind of “clumping” happens in streaks because a success is
immediately another trial, while a failure has to wait for another
streak: failures spread themselves out, while successes can be close
together.


---


## More detail

“The hot hand in basketball” refers to a player being more likely to
make a shot after making one or more prior shots, or generally to have
some stretches of time with higher probability of making shots
compared to lower probabilities in other periods.


Gilovich, Vallone, and Tversky had a [1985 paper][] arguing that there
is no hot hand in basketball, saying that people's belief in the hot
hand comes from cognitive bias. (I read about this first in
[_Thinking, Fast and Slow_][].)

[1985 paper]: https://www.sciencedirect.com/science/article/abs/pii/0010028585900106 "The hot hand in basketball: On the misperception of random sequences"
[_Thinking, Fast and Slow_]: /2011/12/17/selections-from-and-thoughts-on/ "Selections from and thoughts on Thinking, Fast and Slow"


But apparently the 1985 paper was just part of Tversky and Kahneman's
contributions to the replication crisis. The hot hand is a real effect
of non-negligible size.


I read about this in [_Bayesian Workflow_][] (section 10.5), where the
main point is that things can be tricky and you should confirm
everything works the way you think by simulating data with a
generative process and confirming your analysis recovers parameters of
interest.

[_Bayesian Workflow_]: https://avehtari.github.io/Bayesian-Workflow/


I agree, but also: this hot hand stuff is just so darn weird that I
had to think about it for a while.


The original debunking of Tversky's 1985 debunking is a Miller and
Sanjurjo [2018 paper][].

[2018 paper]: https://www.econometricsociety.org/publications/econometrica/2018/11/01/surprised-hot-hand-fallacy-truth-law-small-numbers "Surprised by the Hot Hand Fallacy? A Truth in the Law of Small Numbers"


The issue is this: You want to estimate the probability of a success
after _k_ successes. So you take an ordered finite sample of binary
outcomes and find the fraction of successes after every sequence of
_k_ successes in your sample. This seems reasonable, but it is a
biased estimator: it is biased down, and in some cases it's biased
down by _a lot_.


This graph from the 2018 paper is great:

![graph](graph.png)

I ran my own simulations for a while and eventually realized all you
need is this graph. This graph rewards study.

Notice that for small enough “number of shots,” the estimator is
perfect. It's easy to see why for the case of p=0.5, n=2, k=1. Using H
(heads) for success and T (tails) for failure, there are four
possibilities:

 * TT (n/a)
 * TH (n/a)
 * HT (0 successes after success / 1 trial after a success)
 * HH (1/1)

Half the cases have no trials after a success, so we ignore them. You
have to have an initial success, and then you have 50/50 odds of
getting a success in position two. And this works for other cases as
well, like n=3, k=2: you only evaluate cases with initial HH, so it's
just the final outcome you're using. (These estimates will be very
_noisy_ in that you'll always get 100% or 0%, but in expectation
they're correct.)

So why does the expected proportion dive so precipitously?

Miller and Sanjurjo say that the downward bias can be decomposed into
two factors:

 * sampling-without-replacement
 * streak overlap

I believe the first of these is basically incorrect as a useful
explanation, and the second is pretty good but not perfect.

They say that sampling-without-replacement is the full explanation for
the k=1 (“streak” of one) case. The story is that once you have a
sample, it has a particular number of successes, so the probability of
success _after_ a success is lowered because you know one of the
successes is “used up” already.

This isn't quite wrong, as far as it goes, if you are willing to agree
that it makes sense to talk about things _given a specific number of
successes in your sample._ But you shouldn't agree. Conditioning on
that is weird. Before you run the experiment, you don't have a fixed
number of successes. Consider the case when _p_ is always 0.5: At any
point in the data collection process, _p=0.5_ and nothing else,
regardless of what's come before. Trying to use
sampling-without-replacement as an “explanation” here feels like (but
isn't _quite_) invoking the gambler's fallacy as an explanation, as if
it wasn't a fallacy.

Don't worry: betting on reversion to the mean won't win you millions
in finite chunks of data any more than it will in an unbroken stream
of data.

Miller and Sanjurjo's second explanation, streak overlap, notes
basically that it's much easier to find a second streak of three if
you already have a streak of three, so you're likely to find “clumps”
of streaks. This isn't wrong, but it also applies to “streaks” of one
(contrary to their presentation) so I don't think “overlap” is really
a complete characterization.

Consider the p=0.5, n=3, k=1 case:

 * TTT (n/a)
 * TTH (n/a)
 * HTT (0/1)
 * THT (0/1)
 * HTH (0/1)
 * THH (1/1)
 * HHT (1/2)
 * HHH (2/2)

As before, throw out the cases with no trials after a success - we're
doing rejection sampling, say.

The issue is that the expected proportion here is (3\*0 + 2\*1 + 1\*1/2)
/ 6 ≈ 42%, which is not 50%.

But notice that half the trials after a success come from just a third
of the possible patterns, and further that if we averaged over trials
(positions after success) rather than rates (from length-three data)
everything would be fine: 4 / 8 = 0.5.

I conclude that the problem (and the whole problem) is this uneven
distribution of trials-after-a-success across possible finite samples.

You could go wrong in the _other_ direction if you said something like
“I don't want noisy estimates, so I'll only consider data where there
are a larger number of trials-after-a-success.” In the case here, if
we required two trials-after-success in our n=3 data, the incorrect
estimate would be 75% by either averaging approach. Maybe this is more
obviously wrong, since it's clear that success breeds success, or at
least, success breeds more trials.


A way of thinking about this that feels related to Miller and
Sanjurjo's first explanation, about sampling-without-replacement, is
that any streak has to end. (It could also run into the end of the
data, but that's rare, especially as the data gets longer.) This gets
at the related nature of distribution of trials and successes: It
isn't just that trials clump, it's that trials clump _because of_
success, and failures _can't_ clump because failure itself spreads
them out.


I'll not get deeply into how to avoid the bias problem here, but the
simplest ways seem to be either to (a) count only _initial_ streaks
(so if we're looking for trials after length-2 streaks in THHHH, we
only find one, rather than two) or (b) gather data until you have a
pre-specified number of streaks, rather than just a pre-specified
number of shots.


In any event, I find this to be a really fascinating case of a thing
that is not really so complicated and yet is really quite tricky to
think about, and, as the publication record shows, easy to get wrong.
