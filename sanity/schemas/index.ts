import { article } from "./article";
import { author } from "./author";
import { category } from "./category";
import { embed, tableBlock } from "./objects";
import { review } from "./review";
import { subscriber } from "./subscriber";

export const schemaTypes = [author, category, article, review, subscriber, embed, tableBlock];
