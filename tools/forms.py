"""Turns models into the point sculptures in forms/. Needs numpy, scipy, trimesh, opencv, and the source models at the paths below.
Record, 12 bytes: int16 x,y,z (1.0 = 3 units), uint8 brightness, uint8 motion weight, int8 normal x,y,z, pad."""
import sys;sys.path.insert(0,'.')
from pts import *
import cv2,math
OUT='/home/claude/dartmeadow-studio/forms/';NP=45000
def save(name,P,N,v,k):
    P=np.asarray(P,float);N=np.asarray(N,float);o=np.random.RandomState(7).permutation(len(P))[:NP];P,N,v,k=P[o],N[o],np.asarray(v)[o],np.asarray(k)[o]
    N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
    a=np.zeros(len(P),dtype=[('p','<i2',3),('v','u1'),('k','u1'),('n','i1',3),('x','u1')])
    a['p']=np.clip(P/3*32767,-32767,32767);a['v']=np.clip(v*255,0,255);a['k']=np.clip(k*255,0,255);a['n']=np.clip(N*127,-127,127)
    assert len(a)==NP,(name,len(a)); a.tofile(OUT+name+'.bin');print(name,P.min(0).round(2),P.max(0).round(2))
def edges(L,n,ang=.45):
    A=[];B=[];NN=[]
    for m in L:
        m=trimesh.Trimesh(m.vertices,m.faces,process=False);m.merge_vertices(digits_vertex=4)
        e=m.face_adjacency_edges[m.face_adjacency_angles>ang]
        if len(e): A.append(m.vertices[e[:,0]]);B.append(m.vertices[e[:,1]]);NN.append(m.vertex_normals[e[:,0]])
    A=np.vstack(A);B=np.vstack(B);NN=np.vstack(NN);l=np.linalg.norm(A-B,axis=1);i=np.random.choice(len(l),n,p=l/l.sum());t=np.random.rand(n,1);return A[i]*(1-t)+B[i]*t,NN[i]
np.random.seed(3)
# hummingbird (his sculpt). The wings are unfolded to a neutral spread pose (span = x, chord = z, leading edge forward)
# so the shader can beat them the way a hovering hummingbird does. k = distance along the wing, 0 on the body.
L=load('/mnt/user-data/uploads/d2b12705-DART_Meadow_HummingBird_Export.glb')
P,N,I=sample(L,150000);P=(P-np.array([0,-3.6,-.6]))*.4
sd=np.sign(P[:,0]);M=P*[1,1,1];M[:,0]=np.abs(M[:,0]);NM=N.copy();NM[:,0]*=sd
root=np.array([.2,1.1,-.05]);B=np.array([[.56,.41,-.72],[-.35,.9,.25],[0,0,0]]);B[1]-=B[0]*B[0].dot(B[1]);B[:2]/=np.linalg.norm(B[:2],axis=1)[:,None];B[2]=np.cross(B[1],B[0])
q=(M-root)@B.T;wing=(q[:,0]>.13)&(np.abs(q[:,2])<.32)&(P[:,1]>.98)&(M[:,0]>.24)&(I==3)
nq=NM@B.T;c0=np.polyval(np.polyfit(q[wing,0],q[wing,1],2),q[:,0])*.55
W=np.c_[sd*(.2+q[:,0]),1.1+q[:,2]*.6,-.05+q[:,1]-c0];WN=np.c_[sd*nq[:,0],nq[:,2],nq[:,1]]
P=np.where(wing[:,None],W,P);N=np.where(wing[:,None],WN,N);k=np.where(wing,np.clip(q[:,0]/q[wing,0].max(),.02,1),0)
wi=np.flatnonzero(wing)[:19000];bi=np.flatnonzero(~wing)[:NP-len(wi)];i=np.r_[wi,bi];print('wing points',len(wi),'length',q[wing,0].max().round(2),'chord',W[wing,2].min().round(2),W[wing,2].max().round(2))
save('bird',P[i],N[i],np.random.rand(len(i)),k[i])
# skyboard
L=load('/home/claude/src-space/skyboard_A.glb');P,N,_=sample(L,NP//2);E,EN=edges(L,NP//2+50)
P=np.vstack([P,E]);v=np.r_[np.full(NP//2,.28),np.full(len(E),1.)];N=np.vstack([N,EN]);c=(P.max(0)+P.min(0))/2;P=(P-c)*.105
save('board',P,N,v,np.zeros(len(P)))
# ash tree: opposite branching, pinnate leaves
seg=[];leaf=[]
def rot(v,ax,a): 
    ax=ax/np.linalg.norm(ax);return v*math.cos(a)+np.cross(ax,v)*math.sin(a)+ax*ax.dot(v)*(1-math.cos(a))
def grow(p,d,l,r,depth):
    q=p.copy();n=5
    for i in range(n):
        d=d+np.random.randn(3)*.09+np.array([0,.05,0]);d/=np.linalg.norm(d);e=q+d*l/n;r2=r*(1-.07*i);seg.append((q,e,r2,depth));q=e
    if depth>=7 or l<.07: leaf.append((q,d));return
    a=np.cross(d,np.random.randn(3));a=rot(a,d,0)
    for sgn in (1,-1): grow(q,rot(d,a,sgn*np.random.uniform(.38,.68)),l*np.random.uniform(.7,.84),r*.66,depth+1)
    grow(q,rot(d,a,np.random.uniform(-.15,.15)),l*.8,r*.74,depth+1) if depth<4 else leaf.append((q,d))
grow(np.array([0,-1.75,0]),np.array([.03,1,0]),.86,.115,0)
for a in np.linspace(0,2*math.pi,8)[:-1]:   # roots
    q=np.array([0,-1.72,0]);d=np.array([math.cos(a),-.35,math.sin(a)]);r=.085
    for i in range(9): e=q+d*.1;seg.append((q,e,r,0));q=e;r*=.8;d=d+np.random.randn(3)*.18+[0,.03,0];d/=np.linalg.norm(d)
w=np.array([np.linalg.norm(b-a)*(r+.006)**.62 for a,b,r,_ in seg]);i=np.random.choice(len(seg),17000,p=w/w.sum())
P=[];N=[];v=[]
for j in i:
    a,b,r,dep=seg[j];d=(b-a)/np.linalg.norm(b-a);u=np.cross(d,[.3,.2,.9]);u/=np.linalg.norm(u);t=np.random.rand()*2*math.pi;n=u*math.cos(t)+np.cross(d,u)*math.sin(t);P.append(a+(b-a)*np.random.rand()+n*r);N.append(n);v.append(.3)
nl=28100;li=np.random.randint(0,len(leaf),nl)
for j in li:
    q,d=leaf[j];rs=np.random.RandomState(j*7+np.random.randint(4));dd=d+rs.randn(3)*.8-np.array([0,.15,0]);dd/=np.linalg.norm(dd);u=np.cross(dd,rs.randn(3));u/=np.linalg.norm(u);t=np.random.rand();m=np.random.randint(1,6);s=np.random.choice([-1,1]);ln=.075*t
    x=q+dd*(m*.034)+(u*s+dd*.5)*ln+np.cross(dd,u)*np.random.randn()*.012*math.sin(math.pi*t);P.append(x);N.append(np.cross(dd,u)+rs.randn(3)*.3);v.append(.7+.3*np.random.rand())
P=np.array(P);k=np.clip((P[:,1]+1.75)/3.6,0,1)**1.6;P[:,1]-=.05;save('tree',P,N,v,k)
# Justin's own 3D character, as a relief
im=cv2.imread('/home/claude/shots/justin.png',-1);al=im[...,3]/255.;g=cv2.cvtColor(im[...,:3],cv2.COLOR_BGR2GRAY)/255.
cl=cv2.createCLAHE(3,(8,8)).apply((g*255).astype(np.uint8))/255.
ed=np.hypot(cv2.Sobel(g,cv2.CV_64F,1,0),cv2.Sobel(g,cv2.CV_64F,0,1));ed=np.clip(cv2.GaussianBlur(ed,(0,0),1.2)*2.2,0,1)
yy,xx=np.mgrid[0:1080,0:1080];face=1+1.4*np.exp(-(((xx-560)/190)**2+((yy-250)/230)**2))
fade=np.clip((1075-yy)/230,0,1)**1.3;pr=(al>.9)*(.05+cl**1.5+ed*1.3)*face*fade;i=np.random.choice(pr.size,NP+10,p=pr.ravel()/pr.sum());y,x=np.unravel_index(i,pr.shape)
dt=cv2.distanceTransform((al>.5).astype(np.uint8),cv2.DIST_L2,5);dt=cv2.GaussianBlur(np.sqrt(np.clip(dt/190,0,1)),(0,0),9);z=dt*.75+cv2.GaussianBlur(cl,(0,0),5)*.12
gx=cv2.Sobel(cv2.GaussianBlur(dt,(0,0),6),cv2.CV_64F,1,0)*40;gy=cv2.Sobel(cv2.GaussianBlur(dt,(0,0),6),cv2.CV_64F,0,1)*40
P=np.c_[(x+np.random.rand(len(x))-560)/1080*3.5,(540-y-np.random.rand(len(x)))/1080*3.5,z[y,x]-.45];N=np.c_[-gx[y,x],gy[y,x],np.ones(len(x))]
save('person',P,N,np.clip(cl[y,x]*.95+ed[y,x]*.35,.06,1),np.zeros(len(x)))
# meadow
P=[];N=[];v=[];k=[];nb=1800
bx=np.random.uniform(-3,3,nb);bz=np.random.uniform(-2.9,2.2,nb)
for x0,z0 in zip(bx,bz):
    h=np.random.gamma(9,.055)+.15;b=np.random.randn(2)*.16;seed=np.random.rand()<.16;m=22
    for t in np.sort(np.random.rand(m))**.8: P.append([x0+b[0]*t*t,-1+h*t+.12*math.sin(x0*1.3)+.1*math.cos(z0*1.7),z0+b[1]*t*t]);N.append([b[0],.4,1]);v.append(.18+.5*t);k.append(min(1,h*t*t/.75))
    if seed:
        for _ in range(9): P.append([x0+b[0]+np.random.randn()*.012,-1+h+np.random.rand()*.09+.12*math.sin(x0*1.3)+.1*math.cos(z0*1.7),z0+b[1]+np.random.randn()*.012]);N.append([0,.3,1]);v.append(1);k.append(min(1,h/.75))
for _ in range(320): P.append([np.random.uniform(-3,3),np.random.uniform(-.7,.5),np.random.uniform(-2.9,1.2)]);N.append([0,0,1]);v.append(.95);k.append(.3)
P,N,v,k=map(np.array,(P,N,v,k));i=np.r_[np.arange(len(P)),np.random.randint(0,len(P)-320,NP-len(P))] if len(P)<NP else np.arange(len(P))
P=P[i]+np.random.randn(len(i),3)*.004;N,v,k=N[i],v[i],k[i]
save('meadow',P,N,v,k)
