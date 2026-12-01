+++
date = "2026-12-01"
draft = false
title = "Closing the Funding Metadata Gap: An Open Benchmark and Pipeline for Extracting Funding Data at Scale"
slug = "closing-the-funding-metadata-gap:-an-open-benchmark-and-pipeline-for-extracting-funding-data-at-scale"
authors = ["Adam Buttrick"]
categories = ["Results & Impact"]
tags = ["funding statements"]
media = "/images/blog/dunes-dawn.jpg"
featured = true
+++

High-quality information about who funds research is something the scholarly communications community has been trying to build for many years. Advances in AI/ML are making it much easier for us to extract this information yet there are systemic hurdles to ensuring these new tools and systems are available to us all. COMET is closing this gap with open benchmarks and methods. 

<!--more-->


Information about research funding is one of the largest and longest-standing gaps in the scholarly record. Many works never have their funders and awards registered in source like DOI metadata, even when the text acknowledges them. Advances in AI/ML have made this information much easier to recover, but building extraction methods, creating and maintaining benchmark datasets, paying for compute, and refining the outputs are still costly. For many organisations, those costs put the work out of reach. COMET is a community group building shared approaches to lower these barriers. We think this work is better done together than left to any single organisation or vendor, so we release our methods, data and evaluations for anyone to use, check, and improve.

This post shows what that looks like in practice. We built an open benchmark for evaluating how well models extract funding information from the full text of works, and a low-cost pipeline that performs as well on it as the large open and closed language models we tested. Running the pipeline on nearly three million preprints took less than a day, cost under $1,000, and recovered funding metadata for almost two million of them. We hope the work is useful both as a result in its own right and as a foundation for the community to build on and extend together.

## Recovering funding data from full text

Even when funding is missing from a work's metadata, it is often acknowledged in the text itself, usually in a short statement naming the funders and award numbers. In our analysis, extracting that information is a task large language models already handle well. What remains open is whether fully open-source models can do it cheaply and efficiently enough to cover the millions of backfile works missing this metadata. As with our other work on COMET, answering that question starts with data and evaluations that empirically reflect real-world text.

To build such a benchmark, we took as our input preprints sampled at random from OpenAlex. Because these are often early versions of journal articles, they share the same content but with messier formatting, making them a harder, more realistic test. We then converted each preprint from PDF to text twice: once with a high-fidelity vision language model, and once with a faster, lower-fidelity procedural parsing library that is better suited to large-scale processing. This lets us measure how much conversion quality affects extraction.

From this corpus, we built training and test datasets for two tasks. The first task was locating the funding statement within the full text and extracting it. The second was parsing that statement into its entities, such as funders, award IDs, programs and schemes, and award titles. To make the parsing model more robust, we added three kinds of data to its training set:

* Synthetic statements that incorporated real funder and award ID pairs in Crossref, which allowed the dataset to reflect a wider distribution of these values   
* Real funding statements with synthetic text surrounding them to mirror how a funding statement appears and may be imprecisely extracted from a real work  
* Corrupted statement variants that reproduce various forms of PDF conversion noise, such as hyphenation breaks, lost spaces, and stray XML.

## Building the pipeline

With training data in hand, we trained a model for each task. Each is small enough to process millions of works at low cost. Together, they form a two-stage pipeline.

### Locating the funding statement

A funding statement is usually a few sentences within a document that can run to tens of thousands of words. Rather than handing a whole paper to a large model, we use a cascade of small models to narrow each paper down to its statement. In this cascade:

1. A ModernBERT classifier scores windows of the document and keeps the most promising chunks.  
2. A ModernBERT span head pulls out the exact character span of the statement.  
3. Optionally, a fine-tuned Qwen3-4B rewrites the span to repair conversion damage.

This method recovers funding statements with an F1 of about 0.95 under lenient matching, allowing the next stage to receive a short statement input instead of the full text of the work.

![Funding statement extraction: ModernBERT window classifier, ModernBERT span head, optional Qwen3-4B cleaner; lenient F1 ≈0.95](/images/blog/closing-the-funding-metadata-gap--an-open-benchmark-and-pipeline-for-extracting-funding-data-at-scale/funding-statements-extract-wf.png)

### Parsing the statement into structured metadata

With the statement isolated, a small open-weight model turns each statement into JSON listing each funder with its award IDs, scheme, and award title. We trained this in two steps: supervised fine-tuning on thousands of statement–JSON pairs, then reinforcement learning using an algorithm based on Group Relative Policy Optimization (GRPO). In reinforcement learning the model makes several attempts per statement, and attempts that beat the group average are reinforced.

![GRPO training loop: 8 rollouts per funding statement are scored; the model updates by each reward minus the 0.60 group mean](/images/blog/closing-the-funding-metadata-gap--an-open-benchmark-and-pipeline-for-extracting-funding-data-at-scale/funding-statements-parse-wf.png)

The reward weights funder names most heavily, with some fuzzy matching. Award IDs earn the most credit when nested under the right funder, and partial credit when attached to the wrong one.

![Funding-parsing reward: weighted F0.5 for funder names, award IDs by funder and IDs anywhere; example rollout scores 0.78](/images/blog/closing-the-funding-metadata-gap--an-open-benchmark-and-pipeline-for-extracting-funding-data-at-scale/funding-statements-parse-reward-function.png)

On our held-out benchmark the parser reaches:

| Entity | Precision | Recall |
| :---- | :---- | :---- |
| Funders | ~94% | ~94% |
| Award IDs | ~91% | ~90% |

This performance matches the large open and closed models we tested.

## Proven at scale

For a full-scale test, we wanted to close a gap the community actually needed filled. Through our work with funders in the [Barcelona Declaration's Funding Metadata working group](https://working-groups.barcelona-declaration.org/working_group_3/), we learned that the Dutch Research Council (NWO) needed funding metadata for arXiv works in a physics program it manages. When we spoke with arXiv, it turned out they needed the same metadata, and no existing source had a complete account of it.

We therefore ran our full pipeline across arXiv's roughly three million works. To keep costs down, we rented older A100 GPUs through Hugging Face rather than using the newest hardware. These six-year-old chips can be two to nine times slower than current datacenter-class GPUs, depending on the task. Even so, the run finished in under a day, cost less than $1,000 and recovered funding metadata for about two million works. Finally, we linked each funder to its ROR ID, a persistent identifier for research organisations, using [Crossref's new funder matching approach](https://www.crossref.org/blog/matching-funders-in-scholarly-metadata-linking-names-to-ror-ids/).

The result is a large, open dataset of structured funding metadata for arXiv, released together with the models that produced it, all of which anyone can download, inspect, reuse and build on.

## What comes next

We can now produce high-quality funding metadata at scale, with open models the community can afford to run, and with quality that is measurable and open to refinement. Some more work is already under way:

- DataCite has ingested these new funding references into its community-enrichment layer, so this new funding metadata reaches everyone who harvests from that source.  
- COMET is working with Barcelona Declaration funders to review the results to help us refine the benchmark, pipeline, discover new funded works, and create grant DOI linkages.  
- We’re extending the training and test datasets to cover more languages and contexts, and working with partners to parse new large full-text corpora.

The code, datasets, and models are all open on our GitHub and Hugging Face accounts.You can explore the full project and all it outputs at: [doi.org/10.82461/gc3p-n671](https://doi.org/10.82461/gc3p-n671). Use them, extend them, and if any of this resonates, please get in touch!
