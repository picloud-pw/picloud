export class PostPage {

    comments_styles_path = '/static/posts/css/comments.css'

    post_id = null;

    constructor(container, settings) {
        this.container = container;
        load_styles(this.comments_styles_path);
        let postPage = this.container.querySelector('[data-post-page]');
        this.post_id = postPage.dataset.postId;
        this.display_comments(this.post_id);

        postPage.querySelector("#comment_text").addEventListener("keyup",  (event) => {
            if (event.keyCode === 13) {
                this.add_comment();
            }
        });
    }

    add_comment() {
        let field = document.getElementById("comment_text");

        let data = new FormData();
        data.append("post_id", this.post_id);
        data.append("text", field.value);
        axios.post('/posts/comments/add', data, {headers: {'X-CSRFToken': Cookies.get('csrftoken')}})
            .then((response) => {
                this.display_comments(this.post_id);
                field.value = "";
            })
    }

    delete_comment(comment_id) {
        let data = new FormData();
        data.append("id", comment_id);
        axios.post('/posts/comments/delete', data, {headers: {'X-CSRFToken': Cookies.get('csrftoken')}})
            .then((response) => {
                this.display_comments(this.post_id);
            })
    }

    display_comments(post_id) {
        let container = this.container.querySelector('#comments_list');
        container.classList.add('loading');
        axios.get(`/posts/comments/get?post_id=${post_id}`)
            .then((response) => {
                let comments = response.data['comments'];
                if (comments.length) {
                    container.innerHTML = `<div class="ui comments" id="comments_container"></div>`;
                    for (let comment of comments) {
                        let comment_el = document.createElement('div');
                        comment_el.className = "comment";
                        comment_el.innerHTML = `
                            <a class="avatar" href="/profile/${comment['author']['username']}/">
                                <img src="${comment['author']['avatar']}" alt="ava"> 
                            </a>
                            <div class="content">
                              <a class="author" href="/profile/${comment['author']['username']}/">
                                ${comment['author']['username']}
                              </a>
                              <div class="metadata">
                                <span class="date">${new Date(comment['created_date']).toPrettyString()}</span>
                              </div>
                              <div class="text">${comment['text']}</div>
                              <div class="actions">
                                <a class="delete" id="${comment['id']}_comment_del_btn">
                                    Delete
                                </a>
                              </div>
                            </div>
                        `;
                        document.getElementById('comments_container').appendChild(comment_el);
                        document.getElementById(`${comment['id']}_comment_del_btn`).onclick = () => {
                            this.delete_comment(comment['id'])
                        }
                    }
                } else {
                    container.innerHTML = `
                    <div class="ui basic segment" style="text-align: center">
                      <div class="ui icon header">
                        <i class="comments outline icon"></i>
                        No comments are listed for this post.
                      </div>
                    </div>
                `;
                }
            })
            .finally(() => {
                container.classList.remove('loading');
            })
    }

}
