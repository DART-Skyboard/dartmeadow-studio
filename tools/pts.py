import trimesh,numpy as np,sys
def load(f,skip=()):
    s=trimesh.load(f);L=[]
    for n in s.graph.nodes_geometry:
        T,g=s.graph[n]
        if any(k in n or k in g for k in skip): continue
        m=s.geometry[g].copy();m.apply_transform(T);L.append(m)
    return L
def sample(L,n,seed=1):
    np.random.seed(seed);A=np.array([m.area for m in L]);c=np.round(A/A.sum()*n*1.02).astype(int)+1
    P=[];N=[];I=[]
    for i,(m,k) in enumerate(zip(L,c)):
        p,f=trimesh.sample.sample_surface(m,k,seed=seed);P.append(p);N.append(m.face_normals[f]);I+= [i]*len(p)
    P=np.vstack(P);N=np.vstack(N);I=np.array(I);o=np.random.permutation(len(P))[:n];return P[o],N[o],I[o]
