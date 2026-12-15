# Bayesian Workflow, chapter ten


[Book club][] continues! This is the scientific workflow chapter in
the Bayesian workflow book. It identifies problems including but not
at all limited to p-hacking, and tries to imagine a world where
everybody thinks things through and stops making mistakes. I was
interested in their idea that there could be something like [Lean][]
for science: a structured way of specifying the reasoning and evidence
of scientific work. (It would be nice to see this kind of thing beyond
science too!)

[Book club]: /20261023-bayesian_workflow_chapter_one/ "Bayesian Workflow, chapter one"
[Lean]: https://en.wikipedia.org/wiki/Lean_(proof_assistant)


![cover](cover.png)


---

 * Part 2: Statistical workflow
     * Chapter 10: Statistical inference and scientific inference
         * 10.1: Science as iteration between modeling, data
           collection, and data analysis
             * Degenerate analyses
             * Proofs and estimations
                 * Scurvy as an example
                 * Transparency and peer review
         * 10.2: A virtuous tangle
             * Explicit strategies for justification.
             * Indirect strategies for justification.
         * 10.3: Software assisted workflow
         * 10.4: The replication crisis and its connection to multiple
           levels of variation
         * 10.5: Simulated-data experimentation as virtual replication
             * [The hot hand in basketball][]
             * Beauty and sex ratio
             * Analogy of simulation experiments to preregistration
               and scientific replication
         * 10.6: Exercises

[The hot hand in basketball]: /20261214-hot_hand_reality/ "The hot hand reality"


---

> We wish for a statistics that credibly serves scientific goals
> instead of the too-common substitution of statistical goals for
> scientific ones. We don’t know yet exactly how to achieve this. But
> in this chapter we outline some ideas. (page 175)


---

> Such analyses could be called scientifically degenerate, in the
> sense that they are statistically valid but lack the essential
> quality of scientific relevance. (page 176)


---

> The widespread practice of conditioning on “attention checks” in
> psychology and related fields is an important example of this
> degeneracy in the wild ([Montgomery, Nyhan, and Torres 2018][]).
> (page 176)

[Montgomery, Nyhan, and Torres 2018]: https://www.jstor.org/stable/26598780 "How Conditioning on Posttreatment Variables Can Ruin Your Experiment and What to Do about It"


---

> Another common example of a degenerate analysis is of this kind, the
> misreporting of control estimates as causal eﬀects ([Westreich and
> Greenland 2013][]). (page 176) "Table 2 Fallacy,"

[Westreich and Greenland 2013]: https://pubmed.ncbi.nlm.nih.gov/23371353/ "The table 2 fallacy: presenting and interpreting confounder and modifier coefficients"


---

> Degenerate analyses sometimes arise because estimators are merely
> rhetorically or intuitively, but not logically, connected to goals
> and data in ways other than choice of predictors. One example is the
> so-called “hot hand” phenomenon in sports, discussed in Section
> 10.5. The hot hand is the idea that athletes experience streaks of
> high and low performance during play. An early statistical study of
> shooting in basketball failed to find evidence for the hot hand and
> concluded that the belief was a fallacy arising from flaws in human
> reasoning (Gilovich, Vallone, and Tversky 1985). Despite some
> published criticisms of that work, the view that there was no hot
> hand persisted within academic psychology and economics until Miller
> and Sanjurjo (2018) showed that the streak estimator used by
> Gilovich, Vallone, and Tversky (1985) was systematically biased by
> selection. That earlier paper had no derivation or evaluation of the
> statistical properties of its procedure; it was merely justified by
> intuition. Once a proper estimator was derived using a generative
> model, evidence of the hot hand was found in the original data. This
> all sounds complicated. But there is a clear and generalizable
> lesson: Nearly thirty years of confusion could have been avoided had
> the original researchers simply conducted a simulation study of
> their own estimator. (page 177)

I wrote a whole separate post about the [hot hand][] issue.

[hot hand]: /20261214-hot_hand_reality/ "The hot hand reality"


---

> The degenerate hot hand and methylation analyses are reproducible
> and replicable. They look like science, but they lack any formal
> connection between a generative model of the phenomenon and the
> statistical approach. (page 177)

The methylation stuff is also a selection issue, I believe, about
which data makes it into the analysis: for methylation sites, there's
a "filter" based on whether a site is "conserved."


---

> We could pile up more examples. Social network permutation
> procedures fail to solve the problem that inspired them ([Hart et
> al. 2022][]). Baseline adjustments and other variable constructions
> routinely cause more problems than they solve ([Glymour et al.
> 2005][]). What these real examples have in common is a failure to
> transparently connect scientific goals to statistical procedures.
> (page 177)

[Hart et al. 2022]: https://link.springer.com/article/10.1007/s00265-022-03254-x "Common permutation methods in animal social network analysis do not control for non-independence"
[Glymour et al. 2005]: https://pubmed.ncbi.nlm.nih.gov/15987729/ "When is baseline adjustment useful in analyses of change? An example with education and cognitive change"


The baseline adjustment thing is related to [Lord's paradox][].

[Lord's paradox]: https://en.wikipedia.org/wiki/Lord%27s_paradox


Another related thing: [Kronmal 1993][] on how ratios can cause all
kinds of problems.

[Kronmal 1993]: https://www.jstor.org/stable/2983064 "Spurious Correlation and the Fallacy of the Ratio Standard Revisited"


And: [The Most Dangerous Equation][] on how increased variation with
small sample sizes leads to errors like thinking making schools small
will make them better.

[The Most Dangerous Equation]: https://nsmn1.uh.edu/dgraur/niv/themostdangerousequation.pdf


---

> Mathematicians have developed frameworks for proof workflow and
> visualization. A complete proof can be visualized as a directed
> network of steps (lemmas and assumptions) engendered by proof
> calculi. This allows it to be studied, completed, and checked in a
> distributed but structurally coherent way. The programming language
> Lean (Lean Focused Research Organization 2024) can assist with the
> formal definition of each step, as well as the justifications
> required to move among them. The framework demands logical
> documentation for each definition and claim. A tool like Blueprint
> (Massot 2024) can visualize the proof as a directed network and
> facilitate navigation and inspection. This assists in constructing
> and completing the proof. And just as important, it helps others
> examine and check the proof. (page 178)


---

> We are making a distinction between statistical workflow and its
> virtuous result, a tangle (Cartwright et al. 2023) of concepts that
> form a coherent and reliable scientific project. The graph of this
> analysis does not imply a workflow. Instead it conveys logical and
> computational dependence, not necessarily indicating a temporal
> order. (page 179)

A graph of scientific reasoning/modeling/argument.


---

> What we have in mind goes well beyond constructing and visualizing
> pipelines. (page 181)

This is about what they have in mind for software, where they mostly
are wishing there were good software tools for scientific workflow.


---

> Statistical methods should be integrated into research in a way that
> reliably and honestly addresses scientific goals. (page 182)


---

> A standard mode of inference in biological, behavioral, and social
> science is to establish points of agreement using statistical
> significance. But this approach fails in a world in which
> measurements are noisy, and eﬀects are small: selection on
> statistical significance leads to eﬀect sizes that can be
> drastically overestimated (Gelman and Carlin 2014). The current
> replication crisis in some areas of science arises in part from the
> ill eﬀects of null hypothesis significance testing being used to
> study small eﬀects with noisy data (Gelman 2018c), and various
> intuitions about measurement and bias are wrong (Loken and Gelman
> 2017). In such settings, apparent success comes easily, but genuine
> results require a more serious connection between theory,
> measurement, and data. Given that those appropriate models for data
> are not known, it is important to move among diﬀerent modeling
> possibilities in a scientifically principled and transparent way.
> (page 182)


---

> The original authors of these papers could have saved all of us a
> lot of trouble by simulating 1000 replications of their experiments
> on the computer, either before or after they conducted the actual
> studies. It’s too late for them, but not too late for you to do this
> for your next modeling and analysis problem. (pages 187-188)

The two papers here are the hot hand fallacy one and the
pretty-people-have-more-daughters one.


---

> Thinking about eﬀect sizes and their variation, all sorts of things,
> also seeing if the proposed analysis can recover parameters of
> interest from the simulated data, which is what’s often called
> “power analysis” although we prefer the more general term “design
> analysis.” (pages 188-189)

Here they're talking about how they like pre-registration largely
because it makes you think things through in advance.
